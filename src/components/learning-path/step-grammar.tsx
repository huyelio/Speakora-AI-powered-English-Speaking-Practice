"use client";

import React from "react";
import type { GrammarLessonSnapshot } from "../../modules/grammar/types";
import { ttsUrl } from "../audio/tts-client";
import { GrammarLesson } from "../grammar/grammar-lesson";
import { AcknowledgeButton } from "./activity-actions";

/**
 * The step's grammar lesson, rendered from the snapshot taken when the roadmap was confirmed. Audio is read from the
 * same snapshot. "Mình đã học xong" completes the activity (and marks the lesson in the library); the quiz and the
 * speaking prompt are optional.
 */
export function StepGrammar({ lesson, stepId, activityId, canAcknowledge }: { lesson: GrammarLessonSnapshot; stepId: string; activityId: string; canAcknowledge: boolean }) {
  return (
    <GrammarLesson
      lesson={lesson}
      showTitle={false}
      audioUrl={(sentenceId) => ttsUrl("grammar-step", stepId, sentenceId)}
      footer={canAcknowledge ? <AcknowledgeButton stepId={stepId} activityId={activityId} /> : undefined}
    />
  );
}
