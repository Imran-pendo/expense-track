import { useCallback, useEffect, useState } from "react";
import {
  addContribution,
  createGoal,
  deleteGoal,
  getGoalsByWorkspaceId,
  updateGoal,
} from "@/lib/db/repositories/goals.repo";
import { useDataChanged } from "@/shared/lib/data-events";
import { TRACK_EVENTS, trackEvent } from "@/lib/analytics";
import { projectGoal, trackGoalReached } from "../lib/goal-projection";
import type { Goal, GoalContribution } from "@/types";

export interface UseGoalsReturn {
  goals: Goal[];
  isLoading: boolean;
  addGoal: (goal: Omit<Goal, "id" | "contributions" | "createdAt" | "updatedAt">) => Promise<void>;
  editGoal: (goal: Goal) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;
  contribute: (goalId: string, contribution: Omit<GoalContribution, "id">) => Promise<void>;
  reload: () => Promise<void>;
}

export function useGoals(workspaceId: string): UseGoalsReturn {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      setGoals(await getGoalsByWorkspaceId(workspaceId));
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- existing load-on-mount pattern; reads from IndexedDB
    reload();
  }, [reload]);

  useDataChanged(reload);

  const addGoal = useCallback(
    async (goal: Omit<Goal, "id" | "contributions" | "createdAt" | "updatedAt">) => {
      const now = new Date().toISOString();
      await createGoal({
        ...goal,
        id: crypto.randomUUID(),
        contributions: [],
        createdAt: now,
        updatedAt: now,
      });
      trackEvent(TRACK_EVENTS.goalCreated, { has_deadline: !!goal.deadline });
      await reload();
    },
    [reload]
  );

  const editGoal = useCallback(
    async (goal: Goal) => {
      const previous = goals.find((g) => g.id === goal.id);
      await updateGoal(goal);
      trackEvent(TRACK_EVENTS.goalUpdated, {
        has_deadline: !!goal.deadline,
        name_changed: previous ? previous.name !== goal.name : false,
        target_changed: previous ? previous.targetAmount !== goal.targetAmount : false,
        deadline_changed: previous ? previous.deadline !== goal.deadline : false,
        color_changed: previous ? previous.color !== goal.color : false,
      });
      await reload();
    },
    [goals, reload]
  );

  const removeGoal = useCallback(
    async (id: string) => {
      const removed = goals.find((g) => g.id === id);
      await deleteGoal(id);
      trackEvent(TRACK_EVENTS.goalDeleted, {
        contribution_count: removed?.contributions.length ?? 0,
        was_reached: removed ? projectGoal(removed).isComplete : false,
      });
      await reload();
    },
    [goals, reload]
  );

  const contribute = useCallback(
    async (goalId: string, contribution: Omit<GoalContribution, "id">) => {
      const updated = await addContribution(goalId, { ...contribution, id: crypto.randomUUID() });
      const progress = projectGoal(updated);
      trackEvent(TRACK_EVENTS.contributionAdded, {
        contribution_count: updated.contributions.length,
        progress_percent: Math.round(progress.ratio * 100),
        has_note: !!contribution.note?.trim(),
      });
      // The goal state before this contribution is the saved goal without its newest entry.
      trackGoalReached({ ...updated, contributions: updated.contributions.slice(0, -1) }, updated);
      await reload();
    },
    [reload]
  );

  return { goals, isLoading, addGoal, editGoal, removeGoal, contribute, reload };
}
