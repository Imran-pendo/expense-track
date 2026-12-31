// Pendo Track Event helpers. The Pendo agent attaches the visitor and account
// automatically, so properties only carry event context.

export type TrackEventProperties = Record<string, string | number | boolean>;

interface PendoAgent {
  track?: (eventName: string, properties?: TrackEventProperties) => void;
}

declare global {
  interface Window {
    pendo?: PendoAgent;
  }
}

// Event names must match the track types registered in Pendo exactly.
export const TRACK_EVENTS = {
  accountCreated: "Account created",
  signedIn: "Signed in",
  workspaceCreated: "Workspace created",
  transactionAdded: "Transaction added",
  transactionUpdated: "Transaction updated",
  transactionDeleted: "Transaction deleted",
  transactionAddedViaQuickAdd: "Transaction added via Quick Add",
  receiptAttached: "Receipt attached",
  budgetAlertTriggered: "Budget alert triggered",
  budgetSet: "Budget set",
  budgetCleared: "Budget cleared",
  goalCreated: "Goal created",
  goalUpdated: "Goal updated",
  goalDeleted: "Goal deleted",
  contributionAdded: "Contribution added",
  goalReached: "Goal reached",
  categoryAdded: "Category added",
  categoryUpdated: "Category updated",
  categoryDeleted: "Category deleted",
  profileUpdated: "Profile updated",
  workspaceSettingsSaved: "Workspace settings saved",
  jsonBackupExported: "JSON backup exported",
  transactionsCsvExported: "Transactions CSV exported",
  dataImported: "Data imported",
} as const;

export type TrackEventName = (typeof TRACK_EVENTS)[keyof typeof TRACK_EVENTS];

/** Sends a Pendo Track Event. No-ops when the Pendo agent isn't loaded and never throws. */
export function trackEvent(eventName: TrackEventName, properties?: TrackEventProperties): void {
  try {
    window.pendo?.track?.(eventName, properties);
  } catch {
    // Tracking must never break the app flow.
  }
}
