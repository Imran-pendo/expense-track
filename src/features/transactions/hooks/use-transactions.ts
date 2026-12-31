import { useCallback, useEffect, useState } from "react";
import {
  createTransaction,
  deleteTransaction,
  getTransactionsByWorkspaceId,
  updateTransaction,
} from "@/lib/db/repositories/transactions.repo";
import { toast } from "sonner";
import { getCategoriesByWorkspaceId } from "@/lib/db/repositories/categories.repo";
import { getBudgetsByWorkspaceId } from "@/lib/db/repositories/budgets.repo";
import { checkBudgetThresholds } from "@/features/budgets/lib/budget-alerts";
import { useDataChanged } from "@/shared/lib/data-events";
import { TRACK_EVENTS, trackEvent } from "@/lib/analytics";
import type { Category, Transaction } from "@/types";

export type BudgetAlertSource = "new_transaction" | "edited_transaction" | "quick_add";

export async function notifyBudgetThreshold(
  workspaceId: string,
  tx: Pick<Transaction, "type" | "categoryId" | "amount" | "date">,
  priorTransactions: Transaction[],
  categories: Category[],
  source: BudgetAlertSource = "new_transaction"
): Promise<void> {
  if (tx.type !== "expense") return;
  const budgets = await getBudgetsByWorkspaceId(workspaceId);
  const alert = checkBudgetThresholds(tx, budgets, priorTransactions);
  if (!alert) return;
  const category = categories.find((c) => c.id === alert.categoryId);
  const categoryName = category?.name ?? "Category";
  const percent = Math.round((alert.spent / alert.monthlyLimit) * 100);
  if (alert.level === "over") {
    toast.error(`Budget exceeded: ${categoryName} is at ${percent}% of its monthly limit`);
  } else {
    toast.warning(`Heads up: ${categoryName} is at ${percent}% of its monthly budget`);
  }
  // An expense crossed the 80% or 100% budget threshold and the alert was shown.
  trackEvent(TRACK_EVENTS.budgetAlertTriggered, {
    alert_level: alert.level,
    percent_of_limit: percent,
    is_default_category: category?.isDefault ?? false,
    source,
  });
}

export interface TransactionWithCategory extends Transaction {
  categoryName: string;
  categoryColor: string;
}

export interface UseTransactionsReturn {
  transactions: TransactionWithCategory[];
  categories: Category[];
  isLoading: boolean;
  addTransaction: (tx: Omit<Transaction, "id" | "createdAt" | "updatedAt">) => Promise<Transaction>;
  editTransaction: (tx: Transaction) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  reload: () => Promise<void>;
}

export function useTransactions(workspaceId: string): UseTransactionsReturn {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      const [txs, cats] = await Promise.all([
        getTransactionsByWorkspaceId(workspaceId),
        getCategoriesByWorkspaceId(workspaceId),
      ]);
      setTransactions(txs);
      setCategories(cats);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- existing load-on-mount pattern; reads from IndexedDB
    reload();
  }, [reload]);

  useDataChanged(reload);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const transactionsWithCategory: TransactionWithCategory[] = transactions.map((t) => {
    const cat = categoryMap.get(t.categoryId);
    return {
      ...t,
      categoryName: cat?.name ?? "Uncategorized",
      categoryColor: cat?.color ?? "#6b7280",
    };
  });

  const addTransaction = useCallback(
    async (tx: Omit<Transaction, "id" | "createdAt" | "updatedAt">) => {
      const now = new Date().toISOString();
      const full: Transaction = { ...tx, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
      await createTransaction(full);
      trackEvent(TRACK_EVENTS.transactionAdded, {
        transaction_type: full.type,
        is_recurring: full.isRecurring,
        has_notes: full.notes.trim().length > 0,
        is_default_category: categories.find((c) => c.id === full.categoryId)?.isDefault ?? false,
      });
      await notifyBudgetThreshold(workspaceId, full, transactions, categories, "new_transaction");
      await reload();
      return full;
    },
    [workspaceId, transactions, categories, reload]
  );

  const editTransaction = useCallback(
    async (tx: Transaction) => {
      const updated: Transaction = { ...tx, updatedAt: new Date().toISOString() };
      await updateTransaction(updated);
      const previous = transactions.find((t) => t.id === tx.id);
      trackEvent(TRACK_EVENTS.transactionUpdated, {
        transaction_type: updated.type,
        is_recurring: updated.isRecurring,
        type_changed: previous ? previous.type !== updated.type : false,
        category_changed: previous ? previous.categoryId !== updated.categoryId : false,
        amount_changed: previous ? previous.amount !== updated.amount : false,
        date_changed: previous ? previous.date !== updated.date : false,
      });
      // Exclude the pre-edit version so the threshold check sees the change.
      const priorWithoutTx = transactions.filter((t) => t.id !== tx.id);
      await notifyBudgetThreshold(workspaceId, updated, priorWithoutTx, categories, "edited_transaction");
      await reload();
    },
    [workspaceId, transactions, categories, reload]
  );

  const removeTransaction = useCallback(
    async (id: string) => {
      const removed = transactions.find((t) => t.id === id);
      await deleteTransaction(id);
      // Transaction and its receipts were permanently removed.
      trackEvent(TRACK_EVENTS.transactionDeleted, {
        transaction_type: removed?.type ?? "unknown",
        is_recurring: removed?.isRecurring ?? false,
      });
      await reload();
    },
    [transactions, reload]
  );

  return {
    transactions: transactionsWithCategory,
    categories,
    isLoading,
    addTransaction,
    editTransaction,
    removeTransaction,
    reload,
  };
}
