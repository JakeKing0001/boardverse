"use client";

import { useCallback, useEffect, useState } from 'react';
import { loadProgress, saveProgress } from '../../../services/learn';
import type { LearnProgress } from '../../lib/learn/progress';
import { loadCourseTexts, type CourseTexts } from '../../lib/learn/texts';
import { usePieceContext } from './PieceContext';

/** Testi del corso nella lingua scelta, nulli finché non sono arrivati. */
export function useCourseTexts(): CourseTexts | null {
  const { language } = usePieceContext();
  const [texts, setTexts] = useState<CourseTexts | null>(null);

  useEffect(() => {
    let active = true;
    void loadCourseTexts(language).then((loaded) => { if (active) setTexts(loaded); });
    return () => { active = false; };
  }, [language]);

  return texts;
}

/** Progressi del corso: dal profilo per chi ha un account, altrimenti da questo dispositivo. */
export function useLearnProgress() {
  const { user } = usePieceContext();
  const isSignedIn = Boolean(user);
  const [progress, setProgress] = useState<LearnProgress | null>(null);
  const [isSaved, setIsSaved] = useState(true);

  useEffect(() => {
    let active = true;
    void loadProgress(isSignedIn).then((loaded) => {
      if (!active) return;
      setProgress(loaded.progress);
      setIsSaved(loaded.isSaved);
    });
    return () => { active = false; };
  }, [isSignedIn]);

  const save = useCallback(async (next: LearnProgress) => {
    setProgress(next);
    const saved = await saveProgress(next, isSignedIn);
    setProgress(saved.progress);
    setIsSaved(saved.isSaved);
  }, [isSignedIn]);

  return { progress, isSaved, isSignedIn, save };
}
