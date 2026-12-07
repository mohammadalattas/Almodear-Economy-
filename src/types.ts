import { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'map'
  | 'supply-demand'
  | 'menu-orders'
  | 'exchange'
  | 'associations'
  | 'logistics'
  | 'time-accountability'
  | 'messages'
  | 'governance'
  | 'admin'
  | 'api';

export interface ProfileTarget {
  uid: string;
  almodearUid?: string;
  name?: string;
}

export type ExchangeCurrency = 'USD' | 'SAR' | 'EUR' | 'GBP' | 'AED';

export type ListingKind = 'service' | 'product' | 'job';
export type ListingDirection = 'supply' | 'demand';
export type ListScope = 'district' | 'city' | 'country' | 'global';
export type DemandTier = 'closed' | 'easy' | 'medium' | 'hard';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'video_call_requested';
export type AccountStatus = 'active' | 'blocked' | 'frozen';
export type UserRole = 'member' | 'delegate' | 'ceo' | 'admin';
export type MediaType = 'image' | 'video';

export type AdminPermission =
  | 'hourRates'
  | 'userVerification'
  | 'disputesAndReports'
  | 'witnessExemptions'
  | 'apiGovernance'
  | 'ceoVoting';

export type ApiOperationType =
  | 'availability_log'
  | 'client_time_log'
  | 'p2p_payment'
  | 'c2p_payment'
  | 'service_location'
  | 'external_trigger'
  | 'order_payment'
  | 'order_confirmation'
  | 'subscription_cycle'
  | 'subscription_cancel';

export const BLUEPRINT_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 500,
  CATEGORY_MAX: 60,
  GEO_NAME_MAX: 80,
  SCHEDULE_MAX: 120,
  REASON_MAX: 400,
  EVIDENCE_MAX: 500,
  EMAIL_MAX: 160,
  API_LABEL_MAX: 80,
  WEBHOOK_MAX: 240,
  MEDIA_URL_MAX: 240,
  AD_TITLE_MAX: 100,
  AD_DESC_MAX: 280,
  PAYLOAD_SUMMARY_MAX: 320,
  PAYMENT_METHOD_MAX: 80,
  PAYMENT_DETAILS_MAX: 240,
  MAX_ARRAY_ITEMS: 10,
  ALMODEAR_UID_PATTERN: /^ALM-[A-Z0-9]{1,16}$/,
};

export interface UserProfile {
  uid: string;
  almodearUid: string;
  displayName: string;
  role: UserRole;
  accountStatus?: AccountStatus;
  freezeUntil?: string;
  fraudFlag?: boolean;
  fraudNote?: string;
  isOnline: boolean;
  dailyWorkingHours?: number;
  availabilityHoursPerWeek: number;
  totalAvailableMinutes: number;
  idleAvailableMinutes: number;
  clientsServedCount: number;
  servicesReceivedCount: number;
  earnedHours: number;
  receivedHours: number;
  retirementBonusHours: number;
  deductedHours: number;
  verificationStatus: VerificationStatus;
  livePhotoDataUrl?: string;
  serviceProfile?: string;
  publicContact?: string;
  socialLink?: string;
  adTitle?: string;
  adDescription?: string;
  adMediaUrl?: string;
  adMediaType?: MediaType;
  mutedUids?: string[];
  district: string;
  city: string;
  country: string;
  nationality?: string;
  lat: number;
  lng: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface PictureHistoryEntry {
  id: string;
  uid: string;
  almodearUid: string;
  displayName: string;
  photoDataUrl: string;
  capturedAt?: Timestamp | string;
}

export interface WealthSuccessorRecipient {
  almodearUid: string;
  name: string;
  sharePercent: number;
}

export interface WealthSuccessorPlan {
  ownerUid: string;
  ownerAlmodearUid: string;
  absenceMonths: number;
  successors: WealthSuccessorRecipient[];
  updatedAt?: Timestamp | string;
}

export interface AdminGrant {
  id: string;
  targetUid: string;
  targetAlmodearUid?: string;
  targetName?: string;
  grantType: 'one_time' | 'monthly';
  hoursAmount: number;
  usdEquivalent?: number;
  endDate?: string;
  note?: string;
  status: 'active' | 'completed' | 'cancelled';
  grantedBy: string;
  createdAt?: Timestamp | string;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderAlmodearUid: string;
  senderName?: string;
  recipientUid: string;
  recipientAlmodearUid: string;
  recipientName?: string;
  body: string;
  createdAt?: Timestamp | string;
}

export interface MenuItem {
  id: string;
  itemNumber: string;
  ownerUid: string;
  ownerAlmodearUid: string;
  ownerName?: string;
  kind: 'service' | 'product';
  title: string;
  specification?: string;
  mediaUrl?: string;
  mediaType?: MediaType;
  priceHours: number;
  demandTier?: DemandTier;
  inventory: number;
  salesCount: number;
  allowInstallments?: boolean;
  installmentCount?: number;
  subscriptionInterval?: 'none' | 'monthly' | 'yearly';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface MenuOrder {
  id: string;
  itemId: string;
  itemNumber: string;
  itemTitle: string;
  itemSpecification?: string;
  quantity: number;
  buyerUid: string;
  buyerAlmodearUid?: string;
  buyerName?: string;
  sellerUid: string;
  sellerAlmodearUid?: string;
  sellerName?: string;
  paymentMode: 'one_time' | 'installment' | 'subscription';
  totalHours: number;
  paidHours?: number;
  dailyInstallmentHours?: number;
  usdEquivalent?: number;
  status: 'awaiting_confirmation' | 'confirmed' | 'disputed';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface UserSubscription {
  id: string;
  subscriberUid: string;
  subscriberAlmodearUid: string;
  subscriberName?: string;
  providerUid?: string;
  providerAlmodearUid?: string;
  providerName?: string;
  itemNumber?: string;
  title: string;
  interval: 'monthly' | 'yearly';
  hoursPerCycle: number;
  dailyObligationHours?: number;
  nextDueDate?: string;
  status: 'active' | 'cancel_at_next_due' | 'cancelled';
  isPlatformFee?: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface NetworkListing {
  id: string;
  ownerUid: string;
  ownerAlmodearUid: string;
  ownerName: string;
  kind: ListingKind;
  direction: ListingDirection;
  title: string;
  description?: string;
  category?: string;
  scope: ListScope;
  district: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  demandTier: DemandTier;
  isOnline: boolean;
  availabilitySchedule?: string;
  adTitle?: string;
  adDescription?: string;
  adMediaUrl?: string;
  adMediaType?: MediaType;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ServiceLog {
  id: string;
  providerUid: string;
  providerAlmodearUid?: string;
  providerName?: string;
  clientUid: string;
  clientAlmodearUid?: string;
  clientName?: string;
  listingId?: string;
  listingTitle?: string;
  logType: 'availability' | 'client_session' | 'p2p_payment' | 'c2p_payment';
  durationMinutes: number;
  demandTier: DemandTier;
  usdEquivalent: number;
  retirementBonusMinutes?: number;
  status: 'active' | 'completed' | 'disputed';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ServiceReport {
  id: string;
  reporterUid: string;
  reporterAlmodearUid?: string;
  reporterName?: string;
  targetUid: string;
  targetAlmodearUid?: string;
  targetName?: string;
  reason: string;
  requestedDeductionHours: number;
  roleContext: 'client_to_provider' | 'provider_to_client';
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ExemptionClaim {
  id: string;
  requesterUid: string;
  requesterAlmodearUid?: string;
  requesterName?: string;
  reason: string;
  evidenceSummary: string;
  witnessUid?: string;
  witnessAlmodearUid?: string;
  witnessName?: string;
  witnessStatement?: string;
  status: 'pending' | 'witnessed' | 'approved' | 'rejected';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface HourRatesConfig {
  closedUsd: number;
  easyUsd: number;
  mediumUsd: number;
  hardUsd: number;
  platformMonthlyFeeHours?: number;
  updatedBy?: string;
}

export interface GovernanceSuccessor {
  successorEmail: string;
  successorStartDate: string;
  successorEndDate: string;
  adminAbsent: boolean;
  updatedBy?: string;
}

export interface AdminDelegate {
  uid: string;
  almodearUid: string;
  displayName: string;
  email?: string;
  permissions: AdminPermission[];
  isPrimaryAdmin: boolean;
}

export interface CeoVote {
  voterUid: string;
  voterName: string;
  candidateUid: string;
  candidateName: string;
}

export interface AlmodearApiEndpoint {
  id: string;
  ownerUid: string;
  ownerAlmodearUid: string;
  ownerName: string;
  label: string;
  apiKeyToken: string;
  webhookUrl?: string;
  enabledOperations: ApiOperationType[];
  status: 'active' | 'paused';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ApiOperationRecord {
  id: string;
  apiId: string;
  ownerUid: string;
  actorUid: string;
  actorAlmodearUid: string;
  actorName: string;
  targetAlmodearUid?: string;
  targetName?: string;
  itemNumber?: string;
  itemTitle?: string;
  itemCount?: number;
  operationType: ApiOperationType;
  payloadSummary: string;
  status: 'success' | 'failed';
  createdAt?: Timestamp | string;
}

export interface ExchangeOffer {
  id: string;
  sellerUid: string;
  sellerAlmodearUid: string;
  sellerName: string;
  hoursForSale: number;
  hoursRemaining: number;
  pricePerHour: number;
  currency: ExchangeCurrency;
  paymentMethod: string;
  paymentDetails?: string;
  status: 'open' | 'paused' | 'completed';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ExchangeTrade {
  id: string;
  offerId: string;
  sellerUid: string;
  sellerAlmodearUid: string;
  sellerName: string;
  buyerUid: string;
  buyerAlmodearUid: string;
  buyerName: string;
  hoursAmount: number;
  pricePerHour: number;
  moneyAmount: number;
  currency: ExchangeCurrency;
  paymentMethod?: string;
  paymentReference?: string;
  buyerMarkedPaid: boolean;
  sellerConfirmedMoney: boolean;
  status: 'awaiting_money' | 'money_sent' | 'completed' | 'cancelled';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface PaymentBatchRecipient {
  uid: string;
  almodearUid: string;
  name: string;
  role?: string;
  weight?: number;
  percent: number;
  hours: number;
}

export interface PaymentBatch {
  id: string;
  ownerUid: string;
  ownerAlmodearUid: string;
  ownerName: string;
  title: string;
  associationId?: string;
  totalHours: number;
  recipients: PaymentBatchRecipient[];
  executionCount: number;
  lastExecutedAt?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AssociationScope {
  id: string;
  scope: ListScope;
  country: string;
  city: string;
  district: string;
  leaderUid: string;
  leaderAlmodearUid: string;
  leaderName: string;
}

export interface Association {
  id: string;
  name: string;
  description?: string;
  category?: string;
  creatorUid: string;
  creatorAlmodearUid: string;
  creatorName: string;
  leaderUid: string;
  leaderAlmodearUid: string;
  leaderName: string;
  linkedItemIds: string[];
  linkedItemNumbers: string[];
  bonusProfitHours?: number;
  scopes: AssociationScope[];
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AssociationMember {
  id: string;
  associationId: string;
  uid: string;
  almodearUid: string;
  displayName: string;
  nationality?: string;
  country?: string;
  city?: string;
  district?: string;
  role: 'member' | 'scope_leader' | 'leader';
  status: 'invited' | 'requested' | 'active' | 'left';
  votedLeaderUid?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AssociationProject {
  id: string;
  associationId: string;
  title: string;
  description?: string;
  createdByUid: string;
  createdByName: string;
  status: 'active' | 'completed';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AssociationFunction {
  id: string;
  associationId: string;
  projectId: string;
  title: string;
  description?: string;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AssociationGuideStep {
  id: string;
  text: string;
  imageUrl?: string;
  videoUrl?: string;
  documentUrl?: string;
  linkUrl?: string;
  estimatedCost: number;
  shoppingLinks?: string;
}

export interface AssociationGuide {
  id: string;
  associationId: string;
  projectId: string;
  functionId: string;
  title: string;
  summary?: string;
  authorUid: string;
  authorAlmodearUid?: string;
  authorName: string;
  steps: AssociationGuideStep[];
  totalEstimatedCost: number;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  assignedUids: string[];
  assignedNames: string[];
  executionStatus: 'not_started' | 'in_progress' | 'submitted_complete' | 'confirmed_complete';
  executionReport?: string;
  likesCount: number;
  dislikesCount: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AssociationGuideVote {
  id: string;
  associationId: string;
  guideId: string;
  voterUid: string;
  vote: 'like' | 'dislike';
  updatedAt?: Timestamp | string;
}

export interface AssociationGuideComment {
  id: string;
  associationId: string;
  guideId: string;
  parentCommentId?: string;
  authorUid: string;
  authorAlmodearUid?: string;
  authorName: string;
  body: string;
  createdAt?: Timestamp | string;
}

export interface AssociationChatPollOption {
  id: string;
  label: string;
  voteCount: number;
}

export interface AssociationChatMessage {
  id: string;
  associationId: string;
  targetScopeId: string;
  senderUid: string;
  senderAlmodearUid: string;
  senderName: string;
  body: string;
  messageType: 'text' | 'link' | 'image' | 'video' | 'document' | 'poll';
  mediaUrl?: string;
  pollQuestion?: string;
  pollOptions?: AssociationChatPollOption[];
  createdAt?: Timestamp | string;
}

export interface AssociationPollVote {
  id: string;
  associationId: string;
  messageId: string;
  voterUid: string;
  optionId: string;
  updatedAt?: Timestamp | string;
}

export interface LogisticsService {
  id: string;
  providerUid: string;
  providerAlmodearUid: string;
  providerName: string;
  providerType: 'individual' | 'association';
  associationId?: string;
  associationName?: string;
  title: string;
  itemTypes: string;
  scope: ListScope;
  district: string;
  city: string;
  country: string;
  priceHours: number;
  isOnline: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface DeliveryRequest {
  id: string;
  orderId: string;
  itemNumber: string;
  itemTitle: string;
  buyerUid: string;
  buyerAlmodearUid?: string;
  buyerName: string;
  sellerUid: string;
  sellerName?: string;
  serviceId: string;
  carrierUid: string;
  carrierAlmodearUid?: string;
  carrierName: string;
  providerType: 'individual' | 'association';
  priceHours: number;
  district: string;
  city: string;
  country: string;
  buyerPaid: boolean;
  paymentConfirmedByCarrier: boolean;
  status: 'requested' | 'in_transit' | 'delivered' | 'payment_sent' | 'completed' | 'cancelled';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}
