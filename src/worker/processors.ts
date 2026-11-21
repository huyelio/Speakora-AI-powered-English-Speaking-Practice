import type { AssessmentProvider, SpeechToTextProvider } from "../modules/ai-gateway/openai";
import { parseGeneralAssessmentOutput } from "../modules/assessment/general-schema";
import { parseAssessmentOutput } from "../modules/assessment/schema";
import { parseQuickCheckOutput } from "../modules/assessment/quick-check-schema";
import type { PracticeMode } from "../modules/practice/types";
import type { PronunciationAnalysisProvider } from "../modules/pronunciation-analysis/service";
import { mapSpeakingPronunciationFeedback } from "../modules/practice/pronunciation-feedback";
import type { Locale } from "../i18n/config";

export type ProcessingJob = {
  id: string;
  session_id: string;
  answer_id: string | null;
  job_type: "STT" | "ASSESSMENT";
  attempt_count: number;
  max_attempts: number;
};

export type WorkerAnswer = {
  id: string;
  storageBucket: string;
  storagePath: string;
  mimeType: string;
  durationMs: number | null;
  providerMetadata?: Record<string, unknown>;
};

export type TranscriptPair = {
  sequence: number;
  question: string;
  transcript: string;
  providerMetadata?: Record<string, unknown>;
};

export type AssessmentRecord = {
  sessionId: string;
  assessmentMode: PracticeMode;
  estimatedBand: number | null;
  overallFeedback: string;
  strengths: string[];
  improvements: string[];
  nextSteps: string[];
  provider: "openai";
  model: string;
  promptVersion: string;
  rawOutput: Record<string, unknown>;
};

export interface WorkerDatabase {
  getAnswer(answerId: string): Promise<WorkerAnswer>;
  markAnswerTranscribing(answerId: string): Promise<void>;
  downloadAudio(bucket: string, path: string): Promise<Blob>;
  saveTranscript(input: {
    answerId: string;
    text: string;
    provider: "openai";
    model: string;
    providerMetadata: Record<string, unknown>;
  }): Promise<void>;
  markAnswerTranscribed(answerId: string): Promise<void>;
  countTranscribedAnswers(sessionId: string): Promise<number>;
  enqueueAssessment(sessionId: string): Promise<void>;
  markSessionProcessing(sessionId: string): Promise<void>;
  markJobSucceeded(jobId: string): Promise<void>;
  getSessionContext(sessionId: string): Promise<{ mode: PracticeMode; questionCount: number; sessionKind?: "QUICK_CHECK"; locale?: Locale }>;
  getTranscriptPairs(sessionId: string): Promise<TranscriptPair[]>;
  saveAssessment(record: AssessmentRecord): Promise<void>;
  markSessionCompleted(sessionId: string, completedAt: string): Promise<void>;
  completeSessionRewards(sessionId: string): Promise<{ awardedXp: number }>;
  /** True when the session belongs to a guest session that is expired or being purged (NFR-06). */
  isGuestSessionExpired(sessionId: string): Promise<boolean>;
}

/** A guest job whose 24-hour guest session ran out: no AI call, no write, and no retry. */
export class GuestSessionExpiredError extends Error {
  constructor() {
    super("GUEST_EXPIRED");
    this.name = "GuestSessionExpiredError";
  }
}

export type JobFailureRecord = {
  jobId: string;
  status: "QUEUED" | "FAILED";
  nextRetryAt: string;
  errorMessage: string;
};

export interface WorkerFailureDatabase {
  isAssessmentPublished(sessionId: string): Promise<boolean>;
  markJobSucceeded(jobId: string): Promise<void>;
  markJobFailure(record: JobFailureRecord): Promise<void>;
  markAnswerFailed(answerId: string, errorMessage: string): Promise<void>;
  markSessionFailed(sessionId: string): Promise<void>;
}

type JobFailureHandlerDependencies = {
  db: WorkerFailureDatabase;
  now?: () => Date;
};

export class AssessmentPublishedJobError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    super("Assessment was published, but the job success status could not be persisted.");
    this.name = "AssessmentPublishedJobError";
    this.cause = cause;
  }
}

export function createJobFailureHandler(deps: JobFailureHandlerDependencies) {
  const now = deps.now ?? (() => new Date());

  return async function handleJobFailure(job: ProcessingJob, error: unknown): Promise<void> {
    const delaySeconds = Math.min(60, 2 ** job.attempt_count);
    const nextRetryAt = new Date(now().getTime() + delaySeconds * 1000).toISOString();
    const markRetryable = async (retryError: unknown): Promise<void> => {
      const errorMessage = (retryError instanceof Error ? retryError.message : String(retryError)).slice(0, 1000);
      await deps.db.markJobFailure({ jobId: job.id, status: "QUEUED", nextRetryAt, errorMessage });
    };

    if (error instanceof GuestSessionExpiredError) {
      await deps.db.markJobFailure({ jobId: job.id, status: "FAILED", nextRetryAt, errorMessage: "GUEST_EXPIRED" });
      return;
    }

    let published: boolean;
    try {
      published = await deps.db.isAssessmentPublished(job.session_id);
    } catch (publicationError) {
      await markRetryable(publicationError);
      return;
    }

    if (published || error instanceof AssessmentPublishedJobError) {
      if (error instanceof AssessmentPublishedJobError) {
        try {
          await deps.db.markJobSucceeded(job.id);
          return;
        } catch (reconciliationError) {
          await markRetryable(reconciliationError);
          return;
        }
      }
      await markRetryable(error);
      return;
    }

    const errorMessage = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
    const terminal = job.attempt_count >= job.max_attempts;
    await deps.db.markJobFailure({
      jobId: job.id,
      status: terminal ? "FAILED" : "QUEUED",
      nextRetryAt,
      errorMessage,
    });
    if (terminal && job.answer_id) await deps.db.markAnswerFailed(job.answer_id, errorMessage);
    if (terminal) await deps.db.markSessionFailed(job.session_id);
  };
}

type JobProcessorDependencies = {
  db: WorkerDatabase;
  provider: AssessmentProvider & SpeechToTextProvider;
  pronunciationProvider?: PronunciationAnalysisProvider;
  pronunciationTimeoutMs?: number;
  now?: () => Date;
  sttModel?: string;
  assessmentModel?: string;
};

export function createJobProcessors(deps: JobProcessorDependencies) {
  const now = deps.now ?? (() => new Date());
  const sttModel = deps.sttModel ?? process.env.OPENAI_STT_MODEL ?? "gpt-4o-mini-transcribe";
  const assessmentModel = deps.assessmentModel ?? process.env.OPENAI_ASSESSMENT_MODEL ?? "gpt-5.4-mini";

  /** Checked before each AI call and again before each write, so an expired guest is never processed or saved. */
  async function requireLiveOwner(sessionId: string): Promise<void> {
    if (await deps.db.isGuestSessionExpired(sessionId)) throw new GuestSessionExpiredError();
  }

  async function runStt(job: ProcessingJob): Promise<void> {
    if (!job.answer_id) throw new Error("STT job is missing an answer.");
    await requireLiveOwner(job.session_id);
    const answer = await deps.db.getAnswer(job.answer_id);
    await deps.db.markAnswerTranscribing(answer.id);
    const file = await deps.db.downloadAudio(answer.storageBucket, answer.storagePath);
    const name = answer.storagePath.split("/").pop() || "answer.webm";
    const text = await deps.provider.transcribe(file, name);
    const session = await deps.db.getSessionContext(job.session_id);
    const existingMetadata = answer.providerMetadata ?? {};
    const hasReusablePronunciation = hasStoredPronunciation(existingMetadata, text);
    let providerMetadata = hasReusablePronunciation
      ? existingMetadata
      : withoutPronunciation(existingMetadata);
    if (session.mode === "GENERAL" && session.sessionKind !== "QUICK_CHECK" && text.trim() && deps.pronunciationProvider && !hasReusablePronunciation) {
      try {
        const analysis = await deps.pronunciationProvider.analyze({
          mode: "UNSCRIPTED",
          audio: file,
          fileName: name,
          transcript: text,
          durationMs: answer.durationMs ?? null,
          signal: AbortSignal.timeout(deps.pronunciationTimeoutMs ?? 90_000),
        });
        providerMetadata = {
          ...providerMetadata,
          pronunciation: { provider: "azure", result: analysis.result },
        };
      } catch {
        // Pronunciation is supplemental in free speaking and must not block STT or assessment.
      }
    }
    await requireLiveOwner(job.session_id);
    await deps.db.saveTranscript({
      answerId: answer.id,
      text,
      provider: "openai",
      model: sttModel,
      providerMetadata,
    });
    await deps.db.markAnswerTranscribed(answer.id);

    if (await deps.db.countTranscribedAnswers(job.session_id) === session.questionCount) {
      await deps.db.enqueueAssessment(job.session_id);
      await deps.db.markSessionProcessing(job.session_id);
    }
    await deps.db.markJobSucceeded(job.id);
  }

  async function runAssessment(job: ProcessingJob): Promise<void> {
    await requireLiveOwner(job.session_id);
    const session = await deps.db.getSessionContext(job.session_id);
    const pairs = await deps.db.getTranscriptPairs(job.session_id);
    if (pairs.length !== session.questionCount) {
      throw new Error(`Session does not have ${session.questionCount} transcripts.`);
    }
    const transcriptInput = pairs
      .map((pair) => `Question ${pair.sequence}: ${pair.question}\nAnswer: ${pair.transcript}`)
      .join("\n\n");
    const audioEvidence = session.mode === "GENERAL" && session.sessionKind !== "QUICK_CHECK"
      ? buildGeneralAudioEvidence(pairs)
      : "";
    const input = audioEvidence ? `${transcriptInput}\n\n${audioEvidence}` : transcriptInput;
    const evidence = pairs.map((pair) => pair.transcript).join("\n");
    const providerOutput = session.sessionKind === "QUICK_CHECK"
      ? await deps.provider.assess(input, session.mode, "QUICK_CHECK", session.locale)
      : await deps.provider.assess(input, session.mode, undefined, session.locale);
    const assessment = session.sessionKind === "QUICK_CHECK"
      ? (() => {
          if (session.mode !== "GENERAL" || session.questionCount !== 3) throw new Error("Invalid Quick Check session.");
          const result = parseQuickCheckOutput(providerOutput);
          return {
            assessmentMode: session.mode,
            estimatedBand: null,
            overallFeedback: result.feedback,
            strengths: [], improvements: [], nextSteps: [],
            promptVersion: "quick-check-v1",
            rawOutput: result,
          };
        })()
      : session.mode === "GENERAL"
      ? (() => {
          const result = parseGeneralAssessmentOutput(providerOutput, evidence, { requireLevels: true });
          return {
            assessmentMode: session.mode,
            estimatedBand: null,
            overallFeedback: result.overall_feedback,
            strengths: result.strengths,
            improvements: result.improvements,
            nextSteps: result.next_steps,
            promptVersion: "general-session-v2",
            rawOutput: result,
          };
        })()
      : (() => {
          const result = parseAssessmentOutput(providerOutput, evidence, { requireLevels: true });
          return {
            assessmentMode: session.mode,
            estimatedBand: result.estimated_band,
            overallFeedback: result.overall_feedback,
            strengths: result.strengths,
            improvements: result.improvements,
            nextSteps: result.next_steps,
            promptVersion: "ielts-session-v4",
            rawOutput: result,
          };
        })();

    await requireLiveOwner(job.session_id);
    await deps.db.saveAssessment({
      sessionId: job.session_id,
      ...assessment,
      provider: "openai",
      model: assessmentModel,
    });
    await deps.db.markSessionCompleted(job.session_id, now().toISOString());
    if (session.sessionKind !== "QUICK_CHECK") await deps.db.completeSessionRewards(job.session_id);
    try {
      await deps.db.markJobSucceeded(job.id);
    } catch (error) {
      throw new AssessmentPublishedJobError(error);
    }
  }

  return { runStt, runAssessment };
}

function buildGeneralAudioEvidence(pairs: readonly TranscriptPair[]): string {
  const feedback = mapSpeakingPronunciationFeedback(
    pairs.map((pair) => pair.providerMetadata),
    pairs.length,
  );
  if (!feedback.available) return "";
  const fields = [
    `fluency=${feedback.fluency === "ATTENTION" ? "needs_attention" : "clear"}`,
    `prosody=${feedback.prosody === "ATTENTION" ? "needs_attention" : feedback.prosody === "CLEAR" ? "clear" : "unavailable"}`,
    feedback.wpm == null ? null : `pace_wpm=${feedback.wpm}`,
    `long_pauses=${feedback.longPauseCount ?? 0}`,
    `fillers=${feedback.fillerCount ?? 0}`,
    `repetitions=${feedback.repetitionCount ?? 0}`,
  ].filter((value): value is string => value !== null);
  return `Machine-generated audio evidence (use only for fluency/coherence; do not quote provider scores): ${fields.join(", ")}`;
}

function hasStoredPronunciation(metadata: Record<string, unknown>, referenceText: string): boolean {
  const pronunciation = record(metadata.pronunciation);
  const result = record(pronunciation?.result);
  if (pronunciation?.provider === "azure" && result?.schemaVersion === 2) return true;
  return pronunciation?.provider === "lingolix"
    && result?.schemaVersion === 1
    && result.referenceText === referenceText;
}

function withoutPronunciation(metadata: Record<string, unknown>): Record<string, unknown> {
  const { pronunciation: _pronunciation, ...rest } = metadata;
  return rest;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}
