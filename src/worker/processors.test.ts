import { describe, expect, it, vi } from "vitest";
import {
  createJobFailureHandler,
  createJobProcessors,
  GuestSessionExpiredError,
  type AssessmentRecord,
  type ProcessingJob,
  type WorkerDatabase,
  type WorkerFailureDatabase,
} from "./processors";

const assessmentJob: ProcessingJob = {
  id: "job-1",
  session_id: "session-1",
  answer_id: null,
  job_type: "ASSESSMENT",
  attempt_count: 1,
  max_attempts: 3,
};

const generalOutput = {
  overall_feedback: "Bạn trình bày rõ ràng.",
  criteria: {
    fluency_coherence: { summary: "Mạch ý rõ.", example: null, level: "B1" },
    lexical_resource: { summary: "Từ phù hợp.", example: null, level: "A2" },
    grammatical_range_accuracy: { summary: "Câu khá chính xác.", example: null, level: "B1" },
  },
  strengths: ["Rõ ý"],
  improvements: ["Thêm chi tiết"],
  next_steps: ["Luyện chủ đề Work"],
  useful_phrase: "One reason is that ...",
  recommendation_tags: ["WORK", "VOCABULARY"],
};

const ieltsOutput = {
  estimated_band: 6.5,
  overall_feedback: "Bạn trình bày khá rõ ràng.",
  criteria: {
    fluency_coherence: { summary: "Mạch ý rõ.", example: null, level: "B1" },
    lexical_resource: { summary: "Từ phù hợp.", example: null, level: "A2" },
    grammatical_range_accuracy: { summary: "Câu khá chính xác.", example: null, level: "B1" },
  },
  strengths: ["Rõ ý"],
  improvements: ["Thêm chi tiết"],
  next_steps: ["Luyện mở rộng câu trả lời"],
};

describe("createJobProcessors", () => {
  it("saves a compact quick check without awarding practice rewards", async () => {
    const events: string[] = [];
    const db = assessmentDatabase(events);
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 3, sessionKind: "QUICK_CHECK" });
    db.getTranscriptPairs = vi.fn().mockResolvedValue([
      { sequence: 1, question: "Morning?", transcript: "I wake up early." },
      { sequence: 2, question: "Weekend?", transcript: "I visit my family." },
      { sequence: 3, question: "Changes?", transcript: "I would sleep earlier because I feel tired." },
    ]);
    const output = { estimated_cefr: "B1", feedback: "Your ideas are clear.", recommendation: "Practice expanding your reasons." };
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(output) };
    await createJobProcessors({ db, provider }).runAssessment(assessmentJob);
    expect(provider.assess).toHaveBeenCalledWith(expect.any(String), "GENERAL", "QUICK_CHECK", undefined);
    expect(db.saveAssessment).toHaveBeenCalledWith(expect.objectContaining({ estimatedBand: null, rawOutput: output, strengths: [], improvements: [], nextSteps: [] }));
    expect(events).toEqual(["save", "complete", "succeed"]);
  });

  it("transcribes a quick check without calling supplemental pronunciation", async () => {
    const db = sttDatabase("GENERAL");
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 3, sessionKind: "QUICK_CHECK" });
    db.countTranscribedAnswers = vi.fn().mockResolvedValue(3);
    const provider = { transcribe: vi.fn().mockResolvedValue("I work here."), assess: vi.fn() };
    const pronunciationProvider = { analyze: vi.fn() };
    await createJobProcessors({ db, provider, pronunciationProvider }).runStt(sttJob());
    expect(pronunciationProvider.analyze).not.toHaveBeenCalled();
    expect(db.saveTranscript).toHaveBeenCalledWith(expect.objectContaining({ text: "I work here.", providerMetadata: {} }));
    expect(db.enqueueAssessment).toHaveBeenCalledWith("session-1");
  });

  it("persists a General assessment before rewards and succeeds last", async () => {
    const events: string[] = [];
    const db = assessmentDatabase(events);
    const output = new Proxy(generalOutput, {
      get(target, property, receiver) {
        if (property === "estimated_band") throw new Error("General assessment read estimated_band");
        return Reflect.get(target, property, receiver);
      },
    });
    const provider = {
      transcribe: vi.fn(),
      assess: vi.fn(async (_input: string, mode: "IELTS" | "GENERAL") => {
        events.push(`assess:${mode}`);
        return output;
      }),
    };

    await createJobProcessors({ db, provider, now: () => new Date("2026-08-21T12:00:00Z") }).runAssessment(assessmentJob);

    expect(provider.assess).toHaveBeenCalledWith(expect.stringContaining("Answer: I work in a small team"), "GENERAL", undefined, undefined);
    expect(db.saveAssessment).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: "session-1",
      assessmentMode: "GENERAL",
      estimatedBand: null,
      rawOutput: generalOutput,
    }));
    expect(events).toEqual(["assess:GENERAL", "save", "complete", "reward", "succeed"]);
  });

  it("does not save a model output that lacks a per-criterion level", async () => {
    const db = assessmentDatabase([]);
    const { level: _level, ...lexicalWithoutLevel } = generalOutput.criteria.lexical_resource;
    const provider = {
      transcribe: vi.fn(),
      assess: vi.fn(async () => ({ ...generalOutput, criteria: { ...generalOutput.criteria, lexical_resource: lexicalWithoutLevel } })),
    };

    await createJobProcessors({ db, provider, now: () => new Date("2026-08-21T12:00:00Z") }).runAssessment(assessmentJob).catch(() => undefined);

    expect(db.saveAssessment).not.toHaveBeenCalled();
  });

  it("passes compact stored audio evidence to the General GPT assessment", async () => {
    const db = assessmentDatabase([]);
    db.getTranscriptPairs = vi.fn().mockResolvedValue([{
      sequence: 1,
      question: "Describe your work.",
      transcript: "Um I work here",
      providerMetadata: {
        pronunciation: {
          provider: "azure",
          result: {
            schemaVersion: 2,
            languageCode: "en",
            overall: { accuracy: 82, fluency: 68, prosody: 80 },
            words: [],
            metrics: {
              durationMs: 10_000, wordCount: 20, wpm: 120,
              longPauseCount: 2, fillerCount: 1, repetitionCount: 1,
              examples: ["um"],
            },
          },
        },
      },
    }]);
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 1 });
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(generalOutput) };

    await createJobProcessors({ db, provider }).runAssessment(assessmentJob);

    const assessmentInput = provider.assess.mock.calls[0][0];
    expect(assessmentInput).toContain("Machine-generated audio evidence");
    expect(assessmentInput).toContain("pace_wpm=120");
    expect(assessmentInput).toContain("long_pauses=2");
    expect(assessmentInput).toContain("fillers=1");
    expect(assessmentInput).toContain("repetitions=1");
    expect(assessmentInput).not.toContain("accuracy=82");
  });

  it("does not complete, reward, or succeed when assessment persistence fails", async () => {
    const events: string[] = [];
    const db = assessmentDatabase(events);
    db.saveAssessment = vi.fn(async () => {
      events.push("save");
      throw new Error("assessment write failed");
    });
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(generalOutput) };

    await expect(createJobProcessors({ db, provider }).runAssessment(assessmentJob)).rejects.toThrow("assessment write failed");

    expect(events).toEqual(["save"]);
  });

  it("preserves the IELTS assessment contract and estimated band", async () => {
    const db = assessmentDatabase([]);
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "IELTS", questionCount: 5, locale: "en" });
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(ieltsOutput) };

    await createJobProcessors({ db, provider }).runAssessment(assessmentJob);

    expect(provider.assess).toHaveBeenCalledWith(expect.any(String), "IELTS", undefined, "en");
    expect(db.saveAssessment).toHaveBeenCalledWith(expect.objectContaining({
      assessmentMode: "IELTS",
      estimatedBand: 6.5,
      promptVersion: "ielts-session-v4",
      rawOutput: ieltsOutput,
    }));
  });

  it("upserts one assessment and relies on idempotent zero-XP rewards on retry", async () => {
    const rows = new Map<string, AssessmentRecord>();
    const rewardResults = [45, 0];
    const db = assessmentDatabase([]);
    db.saveAssessment = vi.fn(async (record) => { rows.set(record.sessionId, record); });
    db.completeSessionRewards = vi.fn(async () => ({ awardedXp: rewardResults.shift() ?? 0 }));
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(generalOutput) };
    const processors = createJobProcessors({ db, provider });

    await processors.runAssessment(assessmentJob);
    await processors.runAssessment({ ...assessmentJob, id: "job-retry", attempt_count: 2 });

    expect(rows.size).toBe(1);
    expect(db.completeSessionRewards).toHaveNthReturnedWith(2, Promise.resolve({ awardedXp: 0 }));
  });

  it("recovers a terminal final-status write after publishing rewards without regressing the session", async () => {
    let assessmentSaved = false;
    let sessionStatus = "PROCESSING";
    let jobStatus = "RUNNING";
    let rewardCalls = 0;
    let succeedCalls = 0;
    const db = assessmentDatabase([]);
    db.saveAssessment = vi.fn(async () => { assessmentSaved = true; });
    db.markSessionCompleted = vi.fn(async () => { sessionStatus = "COMPLETED"; });
    db.completeSessionRewards = vi.fn(async () => {
      rewardCalls += 1;
      return { awardedXp: rewardCalls === 1 ? 45 : 0 };
    });
    db.markJobSucceeded = vi.fn(async () => {
      succeedCalls += 1;
      if (succeedCalls === 1) throw new Error("job status write failed");
      jobStatus = "SUCCEEDED";
    });
    const failureDb = failureDatabase({
      markJobSucceeded: db.markJobSucceeded,
      published: () => assessmentSaved && sessionStatus === "COMPLETED",
      onJobFailure: (status) => { jobStatus = status; },
      onSessionFailed: () => { sessionStatus = "FAILED"; },
    });
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(generalOutput) };
    const terminalJob = { ...assessmentJob, attempt_count: 3 };

    let processingError: unknown;
    try {
      await createJobProcessors({ db, provider }).runAssessment(terminalJob);
    } catch (error) {
      processingError = error;
    }
    await createJobFailureHandler({ db: failureDb })(terminalJob, processingError);

    expect({ assessmentSaved, sessionStatus, jobStatus, rewardCalls }).toEqual({
      assessmentSaved: true,
      sessionStatus: "COMPLETED",
      jobStatus: "SUCCEEDED",
      rewardCalls: 1,
    });
    expect(failureDb.markJobFailure).not.toHaveBeenCalled();
    expect(failureDb.markSessionFailed).not.toHaveBeenCalled();
  });

  it("keeps a repeatedly unfinalized published job retryable across a stale terminal rerun", async () => {
    let assessmentSaved = false;
    let sessionStatus = "PROCESSING";
    let jobStatus = "RUNNING";
    let rewardCalls = 0;
    const db = assessmentDatabase([]);
    db.saveAssessment = vi.fn(async () => { assessmentSaved = true; });
    db.markSessionCompleted = vi.fn(async () => { sessionStatus = "COMPLETED"; });
    db.completeSessionRewards = vi.fn(async () => {
      rewardCalls += 1;
      return { awardedXp: rewardCalls === 1 ? 45 : 0 };
    });
    db.markJobSucceeded = vi.fn().mockRejectedValue(new Error("job status write failed"));
    const failureDb = failureDatabase({
      markJobSucceeded: db.markJobSucceeded,
      published: () => assessmentSaved && sessionStatus === "COMPLETED",
      onJobFailure: (status) => { jobStatus = status; },
      onSessionFailed: () => { sessionStatus = "FAILED"; },
    });
    const successfulProvider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(generalOutput) };
    const terminalJob = { ...assessmentJob, attempt_count: 3 };

    let finalizationError: unknown;
    try {
      await createJobProcessors({ db, provider: successfulProvider }).runAssessment(terminalJob);
    } catch (error) {
      finalizationError = error;
    }
    await createJobFailureHandler({ db: failureDb })(terminalJob, finalizationError);

    const staleProvider = { transcribe: vi.fn(), assess: vi.fn().mockRejectedValue(new Error("provider unavailable")) };
    let staleError: unknown;
    try {
      await createJobProcessors({ db, provider: staleProvider }).runAssessment({ ...terminalJob, attempt_count: 4 });
    } catch (error) {
      staleError = error;
    }
    await createJobFailureHandler({ db: failureDb })({ ...terminalJob, attempt_count: 4 }, staleError);

    expect({ assessmentSaved, sessionStatus, jobStatus, rewardCalls }).toEqual({
      assessmentSaved: true,
      sessionStatus: "COMPLETED",
      jobStatus: "QUEUED",
      rewardCalls: 1,
    });
    expect(failureDb.markJobFailure).toHaveBeenCalledTimes(2);
    expect(failureDb.markJobFailure).toHaveBeenNthCalledWith(1, expect.objectContaining({ status: "QUEUED" }));
    expect(failureDb.markJobFailure).toHaveBeenNthCalledWith(2, expect.objectContaining({ status: "QUEUED" }));
    expect(failureDb.markSessionFailed).not.toHaveBeenCalled();
  });

  it("retains terminal failure handling for errors before assessment publication", async () => {
    const failureDb = failureDatabase();
    const terminalJob = { ...assessmentJob, attempt_count: 3 };

    await createJobFailureHandler({ db: failureDb })(terminalJob, new Error("provider failed"));

    expect(failureDb.markJobFailure).toHaveBeenCalledWith(expect.objectContaining({
      jobId: "job-1",
      status: "FAILED",
      errorMessage: "provider failed",
    }));
    expect(failureDb.markSessionFailed).toHaveBeenCalledWith("session-1");
  });

  it("never transcribes or saves for a guest whose 24 hours ran out", async () => {
    const db = sttDatabase("GENERAL");
    db.isGuestSessionExpired = vi.fn().mockResolvedValue(true);
    const provider = { transcribe: vi.fn(), assess: vi.fn() };
    await expect(createJobProcessors({ db, provider }).runStt(sttJob())).rejects.toBeInstanceOf(GuestSessionExpiredError);
    expect(provider.transcribe).not.toHaveBeenCalled();
    expect(db.saveTranscript).not.toHaveBeenCalled();
  });

  it("checks a guest again before saving, so an assessment finished after expiry is dropped", async () => {
    const events: string[] = [];
    const db = assessmentDatabase(events);
    db.isGuestSessionExpired = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const provider = { transcribe: vi.fn(), assess: vi.fn().mockResolvedValue(generalOutput) };
    await expect(createJobProcessors({ db, provider }).runAssessment(assessmentJob)).rejects.toBeInstanceOf(GuestSessionExpiredError);
    expect(provider.assess).toHaveBeenCalledTimes(1);
    expect(db.saveAssessment).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it("fails an expired guest job at once, without a retry or a failed session", async () => {
    const failureDb = failureDatabase();
    await createJobFailureHandler({ db: failureDb })(assessmentJob, new GuestSessionExpiredError());
    expect(failureDb.markJobFailure).toHaveBeenCalledWith(expect.objectContaining({ jobId: "job-1", status: "FAILED", errorMessage: "GUEST_EXPIRED" }));
    expect(failureDb.isAssessmentPublished).not.toHaveBeenCalled();
    expect(failureDb.markSessionFailed).not.toHaveBeenCalled();
  });

  it("enqueues assessment only after all session answers are transcribed", async () => {
    const events: string[] = [];
    const db = assessmentDatabase(events);
    db.getAnswer = vi.fn().mockResolvedValue({
      id: "answer-1",
      storageBucket: "speaking-answers",
      storagePath: "sessions/session-1/answers/answer-1.webm",
      mimeType: "audio/webm",
    });
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 3 });
    db.countTranscribedAnswers = vi.fn().mockResolvedValue(2);
    db.enqueueAssessment = vi.fn(async () => { events.push("enqueue"); });
    const provider = { transcribe: vi.fn().mockResolvedValue("Short answer"), assess: vi.fn() };

    await createJobProcessors({ db, provider }).runStt({
      ...assessmentJob,
      id: "stt-job",
      answer_id: "answer-1",
      job_type: "STT",
    });

    expect(events).not.toContain("enqueue");
  });

  it("finishes STT persistence and assessment enqueue before succeeding the job", async () => {
    const events: string[] = [];
    const db = assessmentDatabase(events);
    db.getAnswer = vi.fn().mockResolvedValue({
      id: "answer-1",
      storageBucket: "speaking-answers",
      storagePath: "sessions/session-1/answers/answer-1.webm",
      mimeType: "audio/webm",
    });
    db.markAnswerTranscribing = vi.fn(async () => { events.push("transcribing"); });
    db.downloadAudio = vi.fn(async () => new Blob(["audio"]));
    db.saveTranscript = vi.fn(async () => { events.push("transcript"); });
    db.markAnswerTranscribed = vi.fn(async () => { events.push("transcribed"); });
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 5 });
    db.countTranscribedAnswers = vi.fn().mockResolvedValue(5);
    db.enqueueAssessment = vi.fn(async () => { events.push("enqueue"); });
    db.markSessionProcessing = vi.fn(async () => { events.push("processing"); });
    const provider = { transcribe: vi.fn().mockResolvedValue("I work in a small team"), assess: vi.fn() };

    await createJobProcessors({ db, provider }).runStt({
      ...assessmentJob,
      id: "stt-job",
      answer_id: "answer-1",
      job_type: "STT",
    });

    expect(provider.transcribe).toHaveBeenCalledWith(expect.any(Blob), "answer-1.webm");
    expect(events).toEqual(["transcribing", "transcript", "transcribed", "enqueue", "processing", "succeed"]);
  });

  it("analyzes General pronunciation from the original audio without using the STT transcript as reference", async () => {
    const db = assessmentDatabase([]);
    const audio = new Blob(["original audio"], { type: "audio/webm" });
    db.getAnswer = vi.fn().mockResolvedValue({
      id: "answer-1",
      storageBucket: "speaking-answers",
      storagePath: "sessions/session-1/answers/answer-1.webm",
      mimeType: "audio/webm",
    });
    db.downloadAudio = vi.fn().mockResolvedValue(audio);
    db.getSessionContext = vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 5 });
    db.countTranscribedAnswers = vi.fn().mockResolvedValue(1);
    const provider = { transcribe: vi.fn().mockResolvedValue("I speak freely"), assess: vi.fn() };
    const normalized = {
      schemaVersion: 1 as const,
      referenceText: "I speak freely",
      scoredText: "I speak freely",
      languageCode: "en" as const,
      overall: { accuracy: 88, completeness: 100, speakingRate: 2 },
      words: [],
    };
    const pronunciationProvider = {
      analyze: vi.fn().mockResolvedValue({ result: normalized, rawResult: { private: true } }),
    };

    await createJobProcessors({ db, provider, pronunciationProvider }).runStt(sttJob());

    expect(pronunciationProvider.analyze).toHaveBeenCalledWith(expect.objectContaining({
      audio,
      fileName: "answer-1.webm",
      mode: "UNSCRIPTED",
      transcript: "I speak freely",
      durationMs: null,
    }));
    expect(pronunciationProvider.analyze).not.toHaveBeenCalledWith(expect.objectContaining({ referenceText: expect.anything() }));
    expect(db.saveTranscript).toHaveBeenCalledWith(expect.objectContaining({
      answerId: "answer-1",
      text: "I speak freely",
      providerMetadata: { pronunciation: { provider: "azure", result: normalized } },
    }));
    expect(JSON.stringify(vi.mocked(db.saveTranscript).mock.calls)).not.toContain("private");
  });

  it("does not run Azure pronunciation for IELTS answers", async () => {
    const db = sttDatabase("IELTS");
    const provider = { transcribe: vi.fn().mockResolvedValue("An IELTS answer"), assess: vi.fn() };
    const pronunciationProvider = { analyze: vi.fn() };

    await createJobProcessors({ db, provider, pronunciationProvider }).runStt(sttJob());

    expect(pronunciationProvider.analyze).not.toHaveBeenCalled();
    expect(db.saveTranscript).toHaveBeenCalledWith(expect.objectContaining({ providerMetadata: {} }));
  });

  it("keeps General STT successful when Azure pronunciation fails", async () => {
    const db = sttDatabase("GENERAL");
    const provider = { transcribe: vi.fn().mockResolvedValue("A useful transcript"), assess: vi.fn() };
    const pronunciationProvider = { analyze: vi.fn().mockRejectedValue(new Error("quota unavailable")) };

    await createJobProcessors({ db, provider, pronunciationProvider }).runStt(sttJob());

    expect(db.saveTranscript).toHaveBeenCalledWith(expect.objectContaining({
      text: "A useful transcript",
      providerMetadata: {},
    }));
    expect(db.markAnswerTranscribed).toHaveBeenCalledWith("answer-1");
    expect(db.markJobSucceeded).toHaveBeenCalledWith("stt-job");
  });

  it("reuses stored pronunciation metadata on an STT retry", async () => {
    const db = sttDatabase("GENERAL");
    const storedResult = {
      schemaVersion: 1 as const,
      referenceText: "A stable transcript",
      scoredText: "A stable transcript",
      languageCode: "en" as const,
      overall: { accuracy: 82, completeness: 100, speakingRate: 2 },
      words: [],
    };
    const storedMetadata = { pronunciation: { provider: "lingolix", result: storedResult } };
    db.getAnswer = vi.fn().mockResolvedValue({
      id: "answer-1",
      storageBucket: "speaking-answers",
      storagePath: "sessions/session-1/answers/answer-1.webm",
      mimeType: "audio/webm",
      providerMetadata: storedMetadata,
    });
    const provider = { transcribe: vi.fn().mockResolvedValue("A stable transcript"), assess: vi.fn() };
    const pronunciationProvider = { analyze: vi.fn() };

    await createJobProcessors({ db, provider, pronunciationProvider }).runStt(sttJob());

    expect(pronunciationProvider.analyze).not.toHaveBeenCalled();
    expect(db.saveTranscript).toHaveBeenCalledWith(expect.objectContaining({
      providerMetadata: storedMetadata,
    }));
  });

  it("bounds supplemental Azure analysis with an abort signal", async () => {
    const db = sttDatabase("GENERAL");
    const provider = { transcribe: vi.fn().mockResolvedValue("A useful transcript"), assess: vi.fn() };
    let receivedSignal: AbortSignal | undefined;
    const pronunciationProvider = {
      analyze: vi.fn((input: { signal?: AbortSignal }) => new Promise<never>((_, reject) => {
        receivedSignal = input.signal;
        if (!input.signal) return reject(new Error("missing timeout signal"));
        input.signal.addEventListener("abort", () => reject(input.signal?.reason), { once: true });
      })),
    };

    await createJobProcessors({
      db,
      provider,
      pronunciationProvider,
      pronunciationTimeoutMs: 1,
    }).runStt(sttJob());

    expect(receivedSignal).toBeInstanceOf(AbortSignal);
    expect(receivedSignal?.aborted).toBe(true);
    expect(db.markJobSucceeded).toHaveBeenCalledWith("stt-job");
  });
});

function sttJob(): ProcessingJob {
  return {
    ...assessmentJob,
    id: "stt-job",
    answer_id: "answer-1",
    job_type: "STT",
  };
}

function sttDatabase(mode: "IELTS" | "GENERAL"): WorkerDatabase {
  const db = assessmentDatabase([]);
  db.getAnswer = vi.fn().mockResolvedValue({
    id: "answer-1",
    storageBucket: "speaking-answers",
    storagePath: "sessions/session-1/answers/answer-1.webm",
    mimeType: "audio/webm",
  });
  db.downloadAudio = vi.fn().mockResolvedValue(new Blob(["audio"], { type: "audio/webm" }));
  db.getSessionContext = vi.fn().mockResolvedValue({ mode, questionCount: 5 });
  db.countTranscribedAnswers = vi.fn().mockResolvedValue(1);
  return db;
}

function assessmentDatabase(events: string[]): WorkerDatabase & {
  saveAssessment: ReturnType<typeof vi.fn>;
  completeSessionRewards: ReturnType<typeof vi.fn>;
} {
  return {
    getAnswer: vi.fn(),
    markAnswerTranscribing: vi.fn(),
    downloadAudio: vi.fn(),
    saveTranscript: vi.fn(),
    markAnswerTranscribed: vi.fn(),
    countTranscribedAnswers: vi.fn(),
    enqueueAssessment: vi.fn(),
    markSessionProcessing: vi.fn(),
    markJobSucceeded: vi.fn(async () => { events.push("succeed"); }),
    getSessionContext: vi.fn().mockResolvedValue({ mode: "GENERAL", questionCount: 5 }),
    getTranscriptPairs: vi.fn().mockResolvedValue([
      { sequence: 1, question: "Describe your work.", transcript: "I work in a small team" },
      { sequence: 2, question: "What do you enjoy?", transcript: "I enjoy helping customers" },
      { sequence: 3, question: "What is difficult?", transcript: "Busy days are difficult" },
      { sequence: 4, question: "How do you learn?", transcript: "I ask my manager" },
      { sequence: 5, question: "What is next?", transcript: "I want a new role" },
    ]),
    saveAssessment: vi.fn(async () => { events.push("save"); }),
    markSessionCompleted: vi.fn(async () => { events.push("complete"); }),
    completeSessionRewards: vi.fn(async () => { events.push("reward"); return { awardedXp: 45 }; }),
    isGuestSessionExpired: vi.fn().mockResolvedValue(false),
  };
}

function failureDatabase(options: {
  markJobSucceeded?: WorkerFailureDatabase["markJobSucceeded"];
  published?: () => boolean;
  onJobFailure?: (status: "QUEUED" | "FAILED") => void;
  onSessionFailed?: () => void;
} = {}): WorkerFailureDatabase & {
  isAssessmentPublished: ReturnType<typeof vi.fn>;
  markJobFailure: ReturnType<typeof vi.fn>;
  markSessionFailed: ReturnType<typeof vi.fn>;
} {
  return {
    isAssessmentPublished: vi.fn(async () => options.published?.() ?? false),
    markJobSucceeded: options.markJobSucceeded ?? vi.fn(),
    markJobFailure: vi.fn(async (input) => { options.onJobFailure?.(input.status); }),
    markAnswerFailed: vi.fn(),
    markSessionFailed: vi.fn(async () => { options.onSessionFailed?.(); }),
  };
}
