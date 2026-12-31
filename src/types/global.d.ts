type PendoMetadataValue = string | number | boolean | string[];

interface PendoVisitor {
  id: string;
  [key: string]: PendoMetadataValue;
}

interface PendoAccount {
  id: string;
  [key: string]: PendoMetadataValue;
}

interface PendoIdentity {
  visitor: PendoVisitor;
  account?: PendoAccount;
}

interface PendoInitializeOptions extends PendoIdentity {
  buildId?: string;
}

interface PendoAgent {
  initialize: (options: PendoInitializeOptions) => void;
  identify: (identity: PendoIdentity) => void;
  // Not stubbed by the install snippet, so it is undefined until the agent loads.
  clearSession?: () => void;
}

// `var` makes pendo a global that is also available as window.pendo, as the install snippet defines it.
// eslint-disable-next-line no-var
declare var pendo: PendoAgent;
