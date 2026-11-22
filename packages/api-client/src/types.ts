import type {
  CreatorRole, Currency, TxRole, DisputeOutcome, DisputeStatus, DraftDocument, DraftDocumentInput, FundsState, ModuleCode, Money, NeedDraft, PlanType, ReleaseMode,
  RequestMessageKind, RequestModule, SettlementMode, TrancheStatus, TxStatus,
  EnrolmentCaseStatus, EnrolmentDocumentInput, ConsentInput, DocumentSide, EnrolmentDocumentStatus, IdDocumentType, EnrolmentLevel, KycResult, FxQuote, PaymentMethod,
  TimelineActor, TimelineEvent, RejectionReason, DashboardGroup, SaleInput, WitnessOutcome, WitnessStatus,
} from '@diaspay/domain';
import type { ProviderSummary } from './need';

/**
 * Demande de paiement (lot X version 2 ; table SQL `tranches`, vue `payment_requests`). `Tranche` reste un alias de transition.
 */
export interface PaymentRequest {
  id: string;
  seq: number;
  label: string;
  amountMinor: number;
  dueDate?: string;
  status: TrancheStatus;
  /** Règle de libération (CONDITIONAL seulement). */
  releaseMode: ReleaseMode;
  contestHours: number;
  contestEndsAt?: string; // ISO
  reference?: string;     // 18 hex minuscules, portée par l’eQR (CONDITIONAL seulement)
  evidenceCount: number;
  /** Date de libération des fonds (CONDITIONAL). */
  releasedAt?: string;
  /** Date d’exécution du paiement (PAID). */
  paidAt?: string;
  /** État des fonds : NONE en DIRECT ; HELD, RELEASED ou RETURNED en CONDITIONAL. */
  fundsState: FundsState;
  /** Suspendue par un litige ouvert avant paiement. */
  onHold: boolean;
  refundedMinor: number;
  expiresAt?: string;
  /** Prestation confirmée (CONDITIONAL). */
  confirmedAt?: string;
  /** Lot A (T6) : première ouverture par le payeur (first_viewed_at, mark_received). */
  firstViewedAt?: string;
  /** Lot A (T6) : litige non résolu sur la demande (dossier distinct ; le statut financier ne change pas). */
  disputeOpen?: boolean;
}
export type Tranche = PaymentRequest;

export interface Transaction {
  id: string;
  /** Code du type de besoin (module, lot X : X6). */
  vertical: ModuleCode;
  /** Mode de règlement (K1) : DIRECT par défaut. */
  settlementMode: SettlementMode;
  /** Le payeur a accepté le principe du plan (K6). */
  acceptedAt?: string;
  purpose: string;
  amount: Money;
  status: TxStatus;
  providerName: string;
  beneficiaryName: string;
  /** Lot X v2 (X6, K13) : référence minimale du bénéficiaire (santé : code ou initiales, jamais un nom). */
  beneficiaryReference?: string;
  tranches: Tranche[];
  createdAt: string;
  /** Nom affiché du payeur (reçu). */
  payerName?: string;
  /** Lot 3 : dossier créé dans l’application. */
  planType?: PlanType;
  documentCount?: number;
  rejectionReason?: string;
  ownerId?: string;
  submittedAt?: string;
  /** Mock uniquement : profils de démonstration parties à la transaction (absent = tous). Sert à tester NOT_A_PARTY. */
  parties?: Persona[];
  /**
   * Lot A (T5) : rôles de l’utilisateur connecté dans cette opération (ses seules lignes de parties : rôle, jamais le
   * numéro d’une autre partie). Décide des actions affichées, à la place du rôle principal du profil.
   */
  myRoles?: TxRole[];
  /** Lot A (T5) : initiateur de l’opération (initiator_id, à défaut le créateur). */
  initiatorId?: string;
  /** Lot A (T6) : première consultation d’une pièce de l’opération par son payeur (0034). */
  payerDocumentsViewedAt?: string;
}

/** Profil de démonstration : le payeur (diaspora) ou le prestataire. */
export type Persona = 'PAYER' | 'PROVIDER';

export interface AuditEntry {
  at: string;
  event: string;
  trancheId?: string;
  detail?: string;
  /** Lot 3 bis : acteur et empreinte de la ligne dans le journal chaîné. */
  actor?: string;
  hash?: string;
}

/**
 * Lot C (T2) : ligne de chronologie lisible par une partie (liste blanche TIMELINE_EVENTS, miroir de request_timeline).
 * L’acteur est toujours un rôle vu par l’utilisateur connecté, jamais un identifiant ni un nom ; aucun texte libre.
 */
export interface TimelineEntry {
  at: string;
  event: TimelineEvent;
  trancheId?: string;
  /** Numéro de la demande (échéance) concernée. */
  seq?: number;
  actor: TimelineActor;
  /** Type de la pièce ouverte (DOCUMENT_VIEWED seulement). */
  documentKind?: string;
}

/** Lot C (T2) : pièce vue dans l’espace de vérification du payeur (miroir de payer_request_view). */
export interface RequestViewDocument {
  id: string; kind: string; name: string; mimeType: string; uploadedAt: string; uploadedBy: TimelineActor;
  /** Première ouverture par l’utilisateur connecté (absente : jamais ouverte). */
  viewedAt?: string;
  /** Nombre d’autres dossiers où la même empreinte apparaît (D-05) : un nombre, rien d’autre. */
  reuseCount: number;
}
export interface RequestViewTranche {
  id: string; seq: number; label: string; amountMinor: number; dueDate?: string; scheduledFor?: string; status: TrancheStatus;
  onHold: boolean; paidAt?: string;
}
/**
 * Lot C (T2) : espace de vérification d’une demande, réservé à son payeur (une seule lecture, critères P-01 et D-05).
 * Étranger : TRANCHE_NOT_FOUND (comme une demande inexistante) ; autre partie : PAYER_ONLY. Aucun numéro de téléphone.
 */
export interface RequestView {
  trancheId: string; txId: string; seq: number; label: string; trancheCount: number;
  status: TrancheStatus; txStatus: TxStatus; settlementMode: SettlementMode; vertical: ModuleCode; purpose: string;
  amountMinor: number; currency: Currency; totalAmountMinor: number; refundedMinor: number;
  beneficiaryName?: string; beneficiaryReference?: string; dueDate?: string; expiresAt?: string; onHold: boolean;
  firstViewedAt?: string; payerDocumentsViewedAt?: string; disputeOpen: boolean;
  /** Initiateur de la demande : nom et niveau vérifiés, sa place (YOU si le payeur l’a créée lui-même). */
  requester: { name?: string; level?: EnrolmentLevel; role: 'YOU' | 'REQUESTER' | 'PROVIDER' };
  /** Établissement payé directement : niveau seulement s’il est rattaché à un compte, sinon « vérifié » ou non. */
  provider: { name: string; verified: boolean; level?: EnrolmentLevel };
  token?: { reference: string; state: 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'USED'; expiresAt?: string };
  documents: RequestViewDocument[];
  plan: { type?: PlanType; acceptedAt?: string; tranches: RequestViewTranche[] };
  timeline: TimelineEntry[];
  /** Lot F (T2) : témoins de cette demande, retirés compris ; le payeur est le seul lecteur de la déclaration (décision F). */
  witnesses: PayerWitness[];
  /** Lot F (T2) : témoins bloquants sans réponse ; tant qu’il y en a, accept_and_pay répond WITNESS_PENDING (W-06). */
  witnessPending: number;
}

/** Lot F (T2) : pièce jointe par un témoin à sa déclaration (empreinte obligatoire, immuable). */
export interface WitnessDocument { id: string; name: string; mimeType: string; contentHash: string; uploadedAt: string }
/** Lot F (T2) : témoin vu par le payeur (miroir de _witness_payer_json, 0054). */
export interface PayerWitness {
  id: string; trancheId: string; status: WitnessStatus; blocking: boolean; subject: string;
  /** Nom et niveau du compte du témoin ; absents tant que le numéro invité n’a pas de compte. */
  name?: string; level?: EnrolmentLevel;
  /** Le numéro saisi par le payeur, seulement tant que le témoin n’a pas de compte. */
  invitedPhone?: string;
  /** Lien déclaré par le témoin (décision B) : false = aucun lien d’intérêt ; absent avant sa réponse. */
  hasLink?: boolean; linkDetail?: string;
  statement?: string; removed: boolean;
  invitedAt: string; respondedAt?: string; declaredAt?: string;
  /** Pièces du témoin, une fois sa déclaration rendue. */
  documents?: WitnessDocument[];
}
/** Lot F (T2) : invitation vue par le témoin (miroir de _witness_json, 0054) : sa demande, rien d’autre (W-07). */
export interface WitnessView {
  id: string; txId: string; status: WitnessStatus; subject: string; blocking: boolean;
  /** La demande attend-elle encore une déclaration (demande ouverte, opération active) ? */
  open: boolean;
  invitedAt: string; respondedAt?: string; declaredAt?: string;
  /** Payeur qui invite : nom et niveau vérifiés ; jamais son numéro. */
  payer: { name?: string; level?: EnrolmentLevel };
  request: {
    vertical: ModuleCode; purpose: string; amountMinor: number; currency: Currency; label: string;
    requesterName?: string; providerName?: string; beneficiaryName?: string;
  };
  hasLink?: boolean; linkDetail?: string; statement?: string;
  /** Pièces non sensibles de la demande, après acceptation seulement (jamais le module Santé, décision A). */
  documents?: Array<{ id: string; kind: string; name: string; mimeType: string }>;
  /** Pièces jointes par le témoin à sa déclaration. */
  myDocuments?: WitnessDocument[];
}
/** Lot F (T2) : réponse du témoin à l’invitation (identité vérifiée, consentement, lien ; W-02, W-03). */
export interface WitnessAcceptance { hasLink: boolean; linkDetail?: string; notCertification: boolean; consentVersion: string; locale: 'fr' | 'en' }
/** Lot F (T2) : déclaration du témoin (W-04) ; fichiers envoyés sous `<opération>/WITNESS/<témoin>/`, empreinte obligatoire. */
export interface WitnessStatementInput {
  outcome: WitnessOutcome; statement: string;
  files?: Array<{ name: string; mimeType?: string; sizeBytes: number; uri: string; contentHash?: string }>;
}

/** Lot D (T2) : échéance vue par l’initiateur (éléments des libellés du Dr et de « En retard »). */
export interface RequesterTranche {
  id: string; seq: number; label: string; amountMinor: number; refundedMinor: number; status: TrancheStatus; onHold: boolean;
  dueDate?: string; scheduledFor?: string; paidAt?: string; firstViewedAt?: string; expiresAt?: string; disputeOpen: boolean; overdue: boolean;
}
/**
 * Lot D (T2) : une opération dont l’utilisateur est l’initiateur (miroir de requester_requests) : payeur par son nom affiché
 * (jamais son numéro), établissement, pièces, question en cours, dernier refus, échéances, chronologie, groupe du tableau de bord.
 */
export interface RequesterRequest {
  txId: string; vertical: ModuleCode; purpose: string; status: TxStatus; settlementMode: SettlementMode; currency: Currency;
  totalAmountMinor: number; planType?: PlanType; createdAt: string; acceptedAt?: string; payerDocumentsViewedAt?: string;
  /** Motif d’un rejet par la revue du bureau (opération annulée). */
  rejectionReason?: string;
  beneficiaryName?: string; beneficiaryReference?: string;
  /** Place de l’initiateur dans l’opération. */
  myRole: 'REQUESTER' | 'PROVIDER';
  payer?: { name?: string; invited: boolean };
  provider: { name: string; verified: boolean; level?: EnrolmentLevel };
  documents: Array<{ id: string; kind: string; name: string; trancheId?: string; uploadedAt: string }>;
  question?: { trancheId: string; seq: number; body: string; at: string };
  refusal?: { trancheId: string; reasonCode?: RejectionReason; note?: string };
  tranches: RequesterTranche[];
  overdue: boolean;
  group: DashboardGroup;
  timeline: TimelineEntry[];
}

/** Lot D (T4) : pièce jointe à une réponse. */
/** Lot E (T2) : QR de présentation d’une vente (référence opaque, à encoder DPP1:<référence>), valable jusqu’à expiresAt. */
export interface PresentationQr { reference: string; expiresAt: string }
/** Lot E (T2) : vente créée par un commerçant, soumise aussitôt avec son premier QR. */
export interface Sale { txId: string; trancheId: string; amountMinor: number; currency: Currency; detail: string; qr: PresentationQr }
/**
 * Lot E (T2) : prise en charge d’un QR de présentation par le client. Nom du commerçant et montant viennent du serveur ;
 * la décision se lit ensuite dans l’espace de vérification (getRequestView).
 */
export interface PresentationClaim { trancheId: string; txId: string; initiatorName: string; amountMinor: number; currency: Currency }
export interface InfoDocument { id: string; trancheId: string; name: string; mimeType: string; sizeBytes: number; contentHash: string; reuseCount: number; uploadedAt: string }

// ——— Lot 3 bis : alertes, litiges, reçus ———

/** Événement métier. Une alerte stocke l’événement, jamais un texte : la langue de l’interface fait le libellé. */
export type NotificationEvent =
  | { type: 'TX_VALIDATED'; txId: string }
  | { type: 'TX_REJECTED'; txId: string; reason: string }
  | { type: 'PAYMENT_READY'; txId: string; trancheId: string }
  | { type: 'TRANCHE_CONFIRMED'; txId: string; trancheId: string; releaseAt?: string }
  | { type: 'TRANCHE_RELEASED'; txId: string; trancheId: string }
  | { type: 'DISPUTE_OPENED'; txId: string; trancheId: string }
  | { type: 'DISPUTE_RESOLVED'; txId: string; trancheId: string; outcome: 'RELEASED' | 'REFUNDED' | 'NO_ACTION' }
  // Lot X : demande initiée par un prestataire (au payeur), décisions du payeur et réponse de l’initiateur (aux autres parties).
  | { type: 'PAYMENT_REQUEST_RECEIVED'; txId: string }
  | { type: 'INFO_REQUESTED'; txId: string; trancheId: string }
  | { type: 'INFO_ANSWERED'; txId: string; trancheId: string }
  | { type: 'REQUEST_REJECTED'; txId: string; trancheId: string }
  // Lot X version 2 : paiement exécuté (règlement direct), plan accepté par le payeur.
  | { type: 'REQUEST_PAID'; txId: string; trancheId: string }
  | { type: 'PLAN_ACCEPTED'; txId: string }
  // Lot F (T2) : invitation (au témoin), réponse et déclaration du témoin (aux payeurs). Jamais le contenu de la déclaration.
  | { type: 'WITNESS_INVITED'; txId: string; witnessId: string }
  | { type: 'WITNESS_ACCEPTED' | 'WITNESS_DECLINED' | 'WITNESS_DECLARED'; txId: string; trancheId: string; witnessId: string }
  // Lot B (T6) : dossier d’enrôlement (aucune opération : txId vide). Motif pour une pièce à reprendre ou un refus.
  | { type: 'ENROLMENT_SUBMITTED' | 'ENROLMENT_IN_REVIEW' | 'ENROLMENT_APPROVED'; txId: string; caseId: string; level: EnrolmentLevel }
  | { type: 'ENROLMENT_RESUBMIT'; txId: string; caseId: string; level: EnrolmentLevel; reason: string; documentKind?: string; side?: DocumentSide }
  | { type: 'ENROLMENT_REJECTED'; txId: string; caseId: string; level: EnrolmentLevel; reason: string };
export interface AppNotification { id: string; event: NotificationEvent; at: string; readAt?: string }

/** Motif d’un litige : code stable, libellé traduit par l’application. */
export type DisputeReason = 'NOT_DELIVERED' | 'INCOMPLETE' | 'WRONG_AMOUNT' | 'OTHER';
/** Litige (lot X version 2) : dossier distinct ; il ne change jamais le statut d’une demande payée. */
export interface DisputeView {
  id: string; txId: string; trancheId: string; reason: string; description: string;
  openedBy: 'PAYER' | 'PROVIDER'; openedAt: string;
  status: DisputeStatus;
  outcome?: DisputeOutcome;
  /** Ouvert avant paiement : la demande est suspendue (on_hold). */
  beforePayment: boolean;
  refundAmountMinor?: number;
  resolvedAt?: string; resolutionNote?: string;
}

export interface Receipt {
  trancheId: string; txId: string; label: string; amountMinor: number; currency: Currency;
  releasedAt: string; payerName: string; providerName: string; purpose: string;
  reference: string; lastHash: string; chainValid: boolean; entryCount: number;
}

export interface TrancheToken {
  trancheId: string;
  reference: string;       // 18 hex, minuscules
  kid: string;
  signature: string;
  simulated: boolean;
  /** ISO. Lot X-C (T7) : absente en règlement direct tant que la durée des demandes n’est pas fixée (le jeton suit la demande). */
  expiresAt?: string;
  usedAt?: string;
}

/** Message d’une demande (lot X) : demande d’informations, réponse de l’initiateur, motif d’un rejet. Immuable. */
export interface RequestMessage {
  id: string;
  txId: string;
  trancheId?: string;
  kind: RequestMessageKind;
  body: string;
  at: string;
  /** Écrit par l’utilisateur connecté. */
  mine: boolean;
  /** Lot C (T4) : motif d’un refus du payeur (code stable) ; body porte alors la précision, ou le code s’il n’y en a pas. */
  reasonCode?: RejectionReason;
}

/** Consultation d’une pièce (lot X, X4) : journalisée par le serveur avant que l’URL ne soit délivrée. */
export interface DocumentAccess {
  id: string;
  /** URL signée de courte durée (Supabase) ou URI locale (simulateur). */
  url: string;
  name: string;
  mimeType: string;
  contentHash?: string;
}

/** Réutilisation d’un justificatif (TrustProof) : un nombre seulement, jamais les données des autres dossiers. */
export interface DocumentReuse { reused: boolean; count: number }

export interface ReferenceInfo {
  trancheId: string;
  txId: string;
  label: string;
  amountMinor: number;
  currency: Currency;
  status: TrancheStatus;
  /** Lot X-C (T7) : absente en règlement direct tant que la durée des demandes n’est pas fixée. */
  expiresAt?: string;
  used: boolean;
  providerName: string;
  beneficiaryName: string;
  purpose: string;
  /** Numéro de la tranche (1-based) et délai de contestation, pour l'affichage. */
  seq: number;
  contestHours: number;
}

/** Contrat unique entre les apps et le serveur. Le mock puis le TrustEngine l'implémentent. */
export interface TransactionApi {
  listTransactions(): Promise<Transaction[]>;
  getTransaction(id: string): Promise<Transaction>;
  /**
   * Paiement d’une tranche (simulé tant que TrustPayWay n’est pas branché). Lot X (X5) : clé d’idempotence ; la même clé
   * rejouée renvoie le même résultat sans nouveau paiement (absente : une clé neuve à chaque appel).
   */
  payTranche(trancheId: string, idempotencyKey?: string): Promise<Transaction>;
  /**
   * Lot X v2 (X5, K10) : devis avant l’autorisation (devise débitée, taux, source, frais par poste, total débité), figé jusqu’à
   * son expiration. payTranche en demande un dans la devise de la demande, puis accepte et paie.
   */
  getQuote(trancheId: string, debitCurrency?: Currency, method?: PaymentMethod): Promise<PaymentQuote>;
  /** Lot C (T5) : moyens de paiement déclarés par le serveur pour une devise débitée (aucune liste en dur dans l’écran). */
  paymentMethods(currency: Currency): Promise<PaymentMethod[]>;
  /** Payeur : accepte la demande et la paie avec ce devis (plafond du niveau contrôlé). Même clé : même tentative. */
  acceptAndPay(trancheId: string, quoteId: string, idempotencyKey?: string): Promise<Transaction>;
  getTranche(trancheId: string): Promise<{ tx: Transaction; tranche: Tranche }>;
  getToken(trancheId: string): Promise<TrancheToken>;                     // jeton d’une demande soumise (CONDITIONAL seulement)
  resolveReference(reference: string): Promise<ReferenceInfo>;            // miroir de resolve_tranche_reference
  confirmByReference(reference: string, deviceTime?: string): Promise<Transaction>; // prestataire (scan eQR), miroir de confirm_by_reference
  approveRelease(trancheId: string): Promise<Transaction>;                // payeur, libération anticipée (CONDITIONAL)
  /** Payeur, mode PAYER_CONFIRM (CONDITIONAL) : confirme la prestation, le délai de contestation démarre. */
  confirmService(trancheId: string): Promise<Transaction>;
  openDispute(trancheId: string, reason: string, description?: string): Promise<Transaction>;
  /** Lot C (T2) : chronologie de l’opération lisible par une partie (liste blanche, acteur = rôle). Étranger : TX_NOT_FOUND. */
  timeline(txId: string): Promise<TimelineEntry[]>;
  /** Lot C (T2) : espace de vérification d’une demande, réservé à son payeur (P-01, D-05). */
  getRequestView(trancheId: string): Promise<RequestView>;
  /** Lot D (T2) : demandes de l’initiateur, pour son tableau de bord et ses fiches de suivi (S-01, S-02, S-07). */
  listMyRequests(): Promise<RequesterRequest[]>;
  /**
   * Lot D (T4) : pièce NOUVELLE jointe à la réponse de l’initiateur, pendant « Informations demandées » seulement (empreinte
   * obligatoire, 3 au plus, journalisée ; réutilisation ailleurs signalée par un nombre). Les pièces existantes ne changent pas.
   */
  addInfoDocument(trancheId: string, file: { name: string; mimeType?: string; sizeBytes: number; uri: string; contentHash?: string }): Promise<InfoDocument>;

  /**
   * Lot E (T2) : vente d’un commerçant (N2 au moins, sinon ENROLMENT_REQUIRED) : montant en francs CFA, détail, client désigné
   * facultatif (jamais soi-même : SELF_PAYER). Soumise aussitôt, avec son premier QR de présentation.
   */
  createSale(input: SaleInput): Promise<Sale>;
  /** Lot E (T2) : nouveau QR de présentation pour une demande soumise de l’initiateur ; l’ancien est révoqué. */
  issuePresentationQr(trancheId: string): Promise<PresentationQr>;
  /**
   * Lot E (T2) : le client prend en charge un QR de présentation (usage unique). Référence inconnue, autre client désigné, ou
   * initiateur : UNKNOWN_REFERENCE (même réponse, tentative comptée) ; sinon TOKEN_REVOKED, TOKEN_USED, TOKEN_EXPIRED, NOT_PAYABLE.
   */
  claimPresentation(reference: string): Promise<PresentationClaim>;

  // Lot F (T2) : témoins (parcours 10 ; W-01 à W-07). La sollicitation par le demandeur est reportée (décision G).
  /**
   * Payeur : désigne un témoin par son numéro pour une demande ouverte ; blocking : attendre sa déclaration avant de payer
   * (K2). Jamais le demandeur, un payeur ou le prestataire (WITNESS_NOT_ALLOWED) ; une fois par personne (WITNESS_DUPLICATE).
   */
  designateWitness(trancheId: string, input: { phone: string; subject: string; blocking: boolean }): Promise<PayerWitness>;
  /** Payeur : retirer le témoin ou ne plus attendre sa déclaration, tant qu’aucune déclaration n’est arrivée (décision C). */
  updateWitness(witnessId: string, action: 'REMOVE' | 'STOP_WAITING'): Promise<PayerWitness>;
  /** Témoin : ses invitations (non retirées), de la plus récente à la plus ancienne. */
  listWitnessInvitations(): Promise<WitnessView[]>;
  /** Témoin : une invitation ; tout autre utilisateur : WITNESS_NOT_FOUND. */
  getWitnessView(witnessId: string): Promise<WitnessView>;
  /** Témoin : accepte (N1 au moins, consentement WITNESS_DECLARATION, aucun lien ou lien déclaré, « pas une certification »). */
  acceptWitness(witnessId: string, input: WitnessAcceptance): Promise<WitnessView>;
  /** Témoin : décline l’invitation (lève l’attente du payeur). */
  declineWitness(witnessId: string): Promise<WitnessView>;
  /** Témoin : déclaration unique et immuable, pièces facultatives (3 au plus) avec empreinte. */
  submitWitnessStatement(witnessId: string, input: WitnessStatementInput): Promise<WitnessView>;

  // Lot 3 : création d’un besoin.
  searchProviders(query: string, vertical: ModuleCode): Promise<ProviderSummary[]>;
  listDrafts(): Promise<NeedDraft[]>;
  getDraft(id: string): Promise<NeedDraft>;
  saveDraft(draft: NeedDraft): Promise<NeedDraft>;            // crée ou met à jour
  deleteDraft(id: string): Promise<void>;
  attachDocument(draftId: string, file: DraftDocumentInput, onProgress?: (p: number) => void): Promise<DraftDocument>;
  removeDocument(draftId: string, documentId: string): Promise<void>;
  submitNeed(draftId: string): Promise<Transaction>;

  // Lot 3 bis.
  listNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  getDispute(trancheId: string): Promise<DisputeView | null>;
  getReceipt(trancheId: string): Promise<Receipt>;
  /** Initiateur : annule l’opération (DRAFT ou ACTIVE) ; en ACTIVE, seules les demandes non payées sont annulées. */
  cancelOperation(txId: string, reason?: string): Promise<Transaction>;

  // Lot X (X1) : sécurité du TrustLink. Aucun lien n’est produit : le jeton ne se lit que par le payeur, dans l’application.
  /** Révocation par l’initiateur (tranche non payée) : le QR et la référence ne valent plus rien (TOKEN_REVOKED). */
  revokeToken(trancheId: string, reason: string): Promise<void>;
  /** Révoque le jeton actif et en émet un nouveau (nouvelle référence, lue ensuite par le payeur avec getToken). */
  reissueToken(trancheId: string, reason?: string): Promise<void>;
  /** Réglage serveur eqr_image_enabled : l’image du QR peut être affichée au payeur (défaut : oui). */
  eqrImageEnabled(): Promise<boolean>;

  // Lot X (X2) : décisions du payeur, sans écran pour l’instant (lot Y).
  /** Le payeur ouvre la demande : première ouverture journalisée (REQUEST_VIEWED), idempotent. */
  markReceived(trancheId: string): Promise<void>;
  requestInfo(trancheId: string, message: string): Promise<Transaction>;   // payeur : SUBMITTED → INFO_REQUESTED
  answerInfo(trancheId: string, message: string): Promise<Transaction>;    // initiateur : INFO_REQUESTED → SUBMITTED
  /** Payeur : → REJECTED (final), jeton révoqué. Lot C (T4) : motif stable obligatoire, précision facultative (P-09). */
  rejectRequest(trancheId: string, reasonCode: RejectionReason, note?: string): Promise<Transaction>;
  /** Payeur : accepte le principe du plan (une fois) ; n’autorise aucun paiement à l’avance (K6). */
  acceptPlan(txId: string): Promise<Transaction>;
  listMessages(trancheId: string): Promise<RequestMessage[]>;

  // Lot X (X3) : création avec un rôle explicite (PROVIDER : prestataire autorisé, payeur désigné par téléphone).
  createDraft(input: { vertical: ModuleCode; creatorRole: CreatorRole }): Promise<NeedDraft>;

  // Lot X (X4) : TrustVault.
  /** Consultation d’une pièce par une partie (ou le personnel) : DOCUMENT_VIEWED journalisé, puis URL de courte durée. */
  getDocumentAccess(documentId: string): Promise<DocumentAccess>;
  /** Cette empreinte apparaît-elle dans d’autres dossiers ? (pièce visible par l’utilisateur ; sinon NOT_FOUND) */
  documentReuse(contentHash: string, txId?: string): Promise<DocumentReuse>;

  // Lot X (X6) : types de besoin décrits par des données (request_modules), lus par l’assistant de création.
  listModules(): Promise<RequestModule[]>;

  // Lot X version 2 (X4) : enrôlement, sans écran (lot Y).
  /** Niveau de l’utilisateur connecté et son dernier dossier. */
  getEnrolment(): Promise<EnrolmentView>;
  /** Dépôt d’un dossier (pièces déjà envoyées dans le bucket « identity », sous <uid>/). N1 et N2 : vérification automatique ; N3 : revue. */
  submitEnrolment(input: { level: EnrolmentLevel; documents: EnrolmentDocumentInput[]; data?: Record<string, string>; consents?: ConsentInput[] }): Promise<EnrolmentCaseView>;

  // Lot B (T6) : pièces d’identité (bucket privé « identity »), reprise d’une pièce désignée.
  /**
   * Envoi d’une photo ou d’un PDF de pièce sous <uid>/ : empreinte SHA-256 calculée avant l’envoi. L’application a déjà
   * réencodé l’image (métadonnées de localisation retirées). Renvoie la référence à passer à submitEnrolment.
   */
  uploadIdentityFile(file: { uri: string; mimeType: string; sizeBytes: number; contentHash?: string }, onProgress?: (p: number) => void): Promise<IdentityFile>;
  /** Remplace la seule pièce à reprendre (statut RESUBMIT) ; les pièces acceptées sont conservées. */
  resubmitEnrolmentDocument(documentId: string, file: IdentityFile): Promise<EnrolmentView>;
}

/** Lot B (T6) : pièce d’identité envoyée, prête à être jointe à un dossier. */
export interface IdentityFile { path: string; contentHash: string; mimeType: string; sizeBytes: number }

/** Lot B (T6) : pièce d’un dossier vue par son titulaire (jamais le chemin de stockage). */
export interface EnrolmentDocumentView {
  id: string; kind: string; documentType?: IdDocumentType; side?: DocumentSide; status: EnrolmentDocumentStatus; reason?: string;
}

/** Lot X version 2 (X4) : dossier d’enrôlement vu par son titulaire. */
export interface EnrolmentCaseView {
  id: string; requestedLevel: EnrolmentLevel; status: EnrolmentCaseStatus; route: 'KYC' | 'MANUAL';
  kycResult?: KycResult; rejectionReason?: string; submittedAt: string; reviewedAt?: string;
  /** Lot B : pièces du dossier (titulaire, my_enrolment) ; les pièces remplacées par une reprise n’y figurent pas. */
  documents?: EnrolmentDocumentView[];
}
export interface EnrolmentView { level: EnrolmentLevel; case?: EnrolmentCaseView }

/** Lot X version 2 (X5) : devis vu par le payeur (montants en unités mineures ; frais dans la devise débitée). */
export type PaymentQuote = Omit<FxQuote, 'payerId' | 'usedAt' | 'attemptId'>;
