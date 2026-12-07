import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  testConnection,
} from './firebase';
import {
  clearAlmodearApiSession,
  generateSecureApiKeyToken,
  getAlmodearAuthHeaders,
} from './lib/apiAuth';
import {
  AdminDelegate,
  AdminGrant,
  AdminPermission,
  AlmodearApiEndpoint,
  ApiOperationRecord,
  ApiOperationType,
  Association,
  CeoVote,
  ChatMessage,
  DeliveryRequest,
  DemandTier,
  ExchangeCurrency,
  ExchangeOffer,
  ExchangeTrade,
  ExemptionClaim,
  GovernanceSuccessor,
  HourRatesConfig,
  LogisticsService,
  MediaType,
  MenuItem,
  MenuOrder,
  NavSection,
  NetworkListing,
  PaymentBatch,
  PaymentBatchRecipient,
  PictureHistoryEntry,
  ProfileTarget,
  ServiceLog,
  ServiceReport,
  UserProfile,
  UserSubscription,
  WealthSuccessorPlan,
  WealthSuccessorRecipient,
} from './types';
import {
  DEFAULT_HOUR_RATES,
  STARTER_EXCHANGE_OFFERS,
  STARTER_MEMBER_PROFILES,
  STARTER_MENU_ITEMS,
  STARTER_NETWORK_LISTINGS,
  formatSequentialAlmodearUid,
  formatSequentialItemNumber,
  getTierUsdRate,
} from './data/catalog';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { MapExplorer } from './components/MapExplorer';
import { UserPublicProfileModal } from './components/UserPublicProfileModal';

const SupplyDemandView = lazy(() =>
  import('./components/SupplyDemandView').then((m) => ({ default: m.SupplyDemandView }))
);
const MenuOrdersView = lazy(() =>
  import('./components/MenuOrdersView').then((m) => ({ default: m.MenuOrdersView }))
);
const TimeAccountabilityView = lazy(() =>
  import('./components/TimeAccountabilityView').then((m) => ({
    default: m.TimeAccountabilityView,
  }))
);
const MessagesView = lazy(() =>
  import('./components/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const GovernanceWitnessView = lazy(() =>
  import('./components/GovernanceWitnessView').then((m) => ({
    default: m.GovernanceWitnessView,
  }))
);
const AdminPanelView = lazy(() =>
  import('./components/AdminPanelView').then((m) => ({ default: m.AdminPanelView }))
);
const AlmodearApiView = lazy(() =>
  import('./components/AlmodearApiView').then((m) => ({ default: m.AlmodearApiView }))
);
const ExchangeView = lazy(() =>
  import('./components/ExchangeView').then((m) => ({ default: m.ExchangeView }))
);
const AssociationsView = lazy(() =>
  import('./components/AssociationsView').then((m) => ({ default: m.AssociationsView }))
);
const LogisticsView = lazy(() =>
  import('./components/LogisticsView').then((m) => ({ default: m.LogisticsView }))
);
const BatchPaymentModal = lazy(() =>
  import('./components/BatchPaymentModal').then((m) => ({ default: m.BatchPaymentModal }))
);

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [activeSection, setActiveSection] = useState<NavSection>('map');
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Domain Data state
  const [listings, setListings] = useState<NetworkListing[]>(STARTER_NETWORK_LISTINGS);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(STARTER_MENU_ITEMS);
  const [orders, setOrders] = useState<MenuOrder[]>([]);
  const [subscriptions, setSubscriptions] = useState<UserSubscription[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pictureHistory, setPictureHistory] = useState<PictureHistoryEntry[]>([]);
  const [wealthSuccessorPlan, setWealthSuccessorPlan] = useState<WealthSuccessorPlan | null>(null);
  const [grants, setGrants] = useState<AdminGrant[]>([]);

  const [hourRates, setHourRates] = useState<HourRatesConfig>(DEFAULT_HOUR_RATES);
  const [successorConfig, setSuccessorConfig] = useState<GovernanceSuccessor>({
    successorEmail: '',
    successorStartDate: '',
    successorEndDate: '',
    adminAbsent: false,
  });
  const [delegates, setDelegates] = useState<AdminDelegate[]>([]);
  const [ceoVotes, setCeoVotes] = useState<CeoVote[]>([]);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [serviceLogs, setServiceLogs] = useState<ServiceLog[]>([]);
  const [reports, setReports] = useState<ServiceReport[]>([]);
  const [exemptions, setExemptions] = useState<ExemptionClaim[]>([]);
  const [apis, setApis] = useState<AlmodearApiEndpoint[]>([]);
  const [apiOperations, setApiOperations] = useState<ApiOperationRecord[]>([]);
  const [exchangeOffers, setExchangeOffers] = useState<ExchangeOffer[]>(STARTER_EXCHANGE_OFFERS);
  const [exchangeTrades, setExchangeTrades] = useState<ExchangeTrade[]>([]);
  const [savedBatches, setSavedBatches] = useState<PaymentBatch[]>([]);
  const [associations, setAssociations] = useState<Association[]>([]);
  const [logisticsServices, setLogisticsServices] = useState<LogisticsService[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRequest[]>([]);
  const [batchModalConfig, setBatchModalConfig] = useState<{
    open: boolean;
    title?: string;
    totalHours?: number;
    associationId?: string;
    recipients?: PaymentBatchRecipient[];
    selectedBatchId?: string;
  }>({ open: false });

  // Cross-view prefill & Public Profile Modal state
  const [profileModalTarget, setProfileModalTarget] = useState<ProfileTarget | null>(null);
  const [selectedSessionListing, setSelectedSessionListing] = useState<NetworkListing | null>(null);
  const [prefillReportTarget, setPrefillReportTarget] = useState<{
    uid: string;
    almodearUid: string;
    name: string;
  } | null>(null);
  const [menuFilterSellerUid, setMenuFilterSellerUid] = useState<string | null>(null);
  const [prefillMessagePeer, setPrefillMessagePeer] = useState<{
    uid: string;
    almodearUid: string;
    name: string;
  } | null>(null);

  const mergedMembers = useMemo(() => {
    const byUid = new Map<string, UserProfile>();
    const seenAlmodear = new Set<string>();
    for (const m of members) {
      byUid.set(m.uid, m);
      if (m.almodearUid) seenAlmodear.add(m.almodearUid);
    }
    for (const seed of STARTER_MEMBER_PROFILES) {
      if (!byUid.has(seed.uid) && !seenAlmodear.has(seed.almodearUid)) {
        byUid.set(seed.uid, seed);
      }
    }
    return Array.from(byUid.values());
  }, [members]);

  const purchasedExchangeHours = useMemo(() => {
    if (!userProfile) return 0;
    return exchangeTrades
      .filter(
        (t) =>
          t.buyerUid === userProfile.uid &&
          t.status === 'completed' &&
          t.sellerConfirmedMoney === true
      )
      .reduce((sum, t) => sum + t.hoursAmount, 0);
  }, [exchangeTrades, userProfile]);

  const soldExchangeHours = useMemo(() => {
    if (!userProfile) return 0;
    return exchangeTrades
      .filter(
        (t) =>
          t.sellerUid === userProfile.uid &&
          t.status === 'completed' &&
          t.sellerConfirmedMoney === true
      )
      .reduce((sum, t) => sum + t.hoursAmount, 0);
  }, [exchangeTrades, userProfile]);

  const batchReceivedHours = useMemo(() => {
    if (!userProfile) return 0;
    return Number(
      serviceLogs
        .filter(
          (l) =>
            l.providerUid === userProfile.uid &&
            (l.listingId === 'batch_payment' || l.listingId === 'delivery_payment') &&
            l.status === 'completed'
        )
        .reduce((sum, l) => sum + (l.durationMinutes || 0) / 60, 0)
        .toFixed(2)
    );
  }, [serviceLogs, userProfile]);

  const isPrimaryAdmin = Boolean(
    firebaseUser?.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser?.emailVerified
  );
  const currentDelegate =
    delegates.find((d) => d.uid === firebaseUser?.uid) || null;
  const isAdminOrDelegate = isPrimaryAdmin || Boolean(currentDelegate);

  const isAccountRestricted =
    userProfile?.accountStatus === 'blocked' ||
    (userProfile?.accountStatus === 'frozen' &&
      (!userProfile.freezeUntil || new Date().toISOString().slice(0, 10) <= userProfile.freezeUntil));

  // Theme class sync on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Google Maps Demo Key Quota Listener
  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Startup Firestore connectivity probe
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener + sequential ALM-1..N profile provisioning
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        clearAlmodearApiSession();
        setUserProfile(null);
        return;
      }

      const userDocRef = doc(db, 'users', user.uid);
      try {
        const snap = await getDoc(userDocRef);
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        } else {
          let nextUidNumber = 1;
          try {
            const counterRef = doc(db, 'counters', 'almodear_uid');
            nextUidNumber = await runTransaction(db, async (tx) => {
              const cSnap = await tx.get(counterRef);
              const next = cSnap.exists() ? Number(cSnap.data().lastNumber || 0) + 1 : 1;
              tx.set(counterRef, { lastNumber: next });
              return next;
            });
          } catch {
            nextUidNumber = Math.max(1, Math.floor(Date.now() % 100000));
          }

          const almodearUid = formatSequentialAlmodearUid(nextUidNumber);
          const isPrimary =
            user.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase() &&
            user.emailVerified;

          const newProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
            uid: user.uid,
            almodearUid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'Member').slice(0, 80),
            role: isPrimary ? 'admin' : 'member',
            accountStatus: 'active',
            isOnline: true,
            dailyWorkingHours: 8,
            availabilityHoursPerWeek: 20,
            totalAvailableMinutes: 120,
            idleAvailableMinutes: 30,
            clientsServedCount: 0,
            servicesReceivedCount: 0,
            earnedHours: 2,
            receivedHours: 0,
            retirementBonusHours: 0,
            deductedHours: 0,
            verificationStatus: isPrimary ? 'verified' : 'unverified',
            district: 'Al Olaya',
            city: 'Riyadh',
            country: 'Saudi Arabia',
            nationality: 'Saudi Arabian',
            lat: 24.7136,
            lng: 46.6753,
          };
          await setDoc(userDocRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
            uid: user.uid,
            email: user.email || `${user.uid}@almodear.network`,
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newProfile);
        }
      } catch (err) {
        console.error('Profile sync error:', err);
      }
    });
    return unsub;
  }, []);

  // Public listings, menu_items & rates initial fetch + live listener
  useEffect(() => {
    const ratesRef = doc(db, 'config', 'rates');
    getDoc(ratesRef)
      .then((snap) => {
        if (snap.exists()) {
          setHourRates({
            ...DEFAULT_HOUR_RATES,
            ...(snap.data() as HourRatesConfig),
          });
        }
      })
      .catch(() => {
        // fallback to defaults
      });

    const listingsQuery = query(
      collection(db, 'listings'),
      where('kind', 'in', ['service', 'product', 'job']),
      limit(60)
    );
    const unsubListings = onSnapshot(
      listingsQuery,
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NetworkListing, 'id'>),
        }));
        setListings(docs.length > 0 ? [...docs, ...STARTER_NETWORK_LISTINGS] : STARTER_NETWORK_LISTINGS);
      },
      (err) => {
        console.warn('Listings snapshot fallback:', err.message);
      }
    );

    const menuQuery = query(
      collection(db, 'menu_items'),
      where('kind', 'in', ['service', 'product']),
      limit(60)
    );
    const unsubMenu = onSnapshot(
      menuQuery,
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MenuItem, 'id'>),
        }));
        setMenuItems(docs.length > 0 ? [...docs, ...STARTER_MENU_ITEMS] : STARTER_MENU_ITEMS);
      },
      (err) => {
        console.warn('Menu snapshot fallback:', err.message);
      }
    );

    const offersQuery = query(
      collection(db, 'exchange_offers'),
      where('status', 'in', ['open', 'paused', 'completed']),
      limit(60)
    );
    const unsubOffers = onSnapshot(
      offersQuery,
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExchangeOffer, 'id'>),
        }));
        setExchangeOffers(
          docs.length > 0 ? [...docs, ...STARTER_EXCHANGE_OFFERS] : STARTER_EXCHANGE_OFFERS
        );
      },
      (err) => {
        console.warn('Exchange offers snapshot fallback:', err.message);
      }
    );

    const logisticsQuery = query(
      collection(db, 'logistics_services'),
      where('scope', 'in', ['district', 'city', 'country', 'global']),
      limit(60)
    );
    const unsubLogistics = onSnapshot(
      logisticsQuery,
      (snap) => {
        setLogisticsServices(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LogisticsService, 'id'>),
          }))
        );
      },
      (err) => {
        console.warn('Logistics snapshot fallback:', err.message);
      }
    );

    return () => {
      unsubListings();
      unsubMenu();
      unsubOffers();
      unsubLogistics();
    };
  }, []);

  // Authenticated Firestore subscriptions
  const uid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'users'), where('almodearUid', '>=', 'ALM-'), limit(60)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubDelegates = onSnapshot(
      query(collection(db, 'admins'), where('almodearUid', '>=', 'ALM-'), limit(30)),
      (snap) => {
        setDelegates(snap.docs.map((d) => d.data() as AdminDelegate));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    const unsubVotes = onSnapshot(
      query(collection(db, 'ceo_votes'), where('candidateUid', '!=', ''), limit(50)),
      (snap) => {
        setCeoVotes(snap.docs.map((d) => d.data() as CeoVote));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'ceo_votes')
    );

    const unsubExemptions = onSnapshot(
      query(
        collection(db, 'exemptions'),
        where('status', 'in', ['pending', 'witnessed', 'approved', 'rejected']),
        limit(50)
      ),
      (snap) => {
        setExemptions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExemptionClaim, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'exemptions')
    );

    // Picture history (all for admin, own for member)
    const picQuery = isAdminOrDelegate
      ? query(collection(db, 'picture_history'), limit(100))
      : query(collection(db, 'picture_history'), where('uid', '==', uid), limit(30));
    const unsubPics = onSnapshot(
      picQuery,
      (snap) => {
        setPictureHistory(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PictureHistoryEntry, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'picture_history')
    );

    // Wealth successor plan
    const unsubWealth = onSnapshot(
      doc(db, 'wealth_successors', uid),
      (snap) => {
        setWealthSuccessorPlan(snap.exists() ? (snap.data() as WealthSuccessorPlan) : null);
      },
      () => {
        // ignore if not yet created
      }
    );

    // Grants
    const grantsQuery = isAdminOrDelegate
      ? query(collection(db, 'grants'), limit(60))
      : query(collection(db, 'grants'), where('targetUid', '==', uid), limit(30));
    const unsubGrants = onSnapshot(
      grantsQuery,
      (snap) => {
        setGrants(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminGrant, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'grants')
    );

    // Messages (merge sent + received cleanly so rules pass)
    let sentMsgs: ChatMessage[] = [];
    let recvMsgs: ChatMessage[] = [];
    const syncMsgs = () => {
      const merged = new Map<string, ChatMessage>();
      [...sentMsgs, ...recvMsgs].forEach((m) => merged.set(m.id, m));
      setMessages(Array.from(merged.values()));
    };
    const unsubSentMsgs = onSnapshot(
      query(collection(db, 'messages'), where('senderUid', '==', uid), limit(60)),
      (snap) => {
        sentMsgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
        syncMsgs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
    );
    const unsubRecvMsgs = onSnapshot(
      query(collection(db, 'messages'), where('recipientUid', '==', uid), limit(60)),
      (snap) => {
        recvMsgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
        syncMsgs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
    );

    // Orders (buyer + seller merged, or all for admin)
    let buyerOrders: MenuOrder[] = [];
    let sellerOrders: MenuOrder[] = [];
    const syncOrders = () => {
      const merged = new Map<string, MenuOrder>();
      [...buyerOrders, ...sellerOrders].forEach((o) => merged.set(o.id, o));
      setOrders(Array.from(merged.values()));
    };
    const unsubBuyerOrders = onSnapshot(
      isAdminOrDelegate
        ? query(collection(db, 'orders'), limit(60))
        : query(collection(db, 'orders'), where('buyerUid', '==', uid), limit(40)),
      (snap) => {
        buyerOrders = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuOrder, 'id'>) }));
        syncOrders();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );
    const unsubSellerOrders = onSnapshot(
      query(collection(db, 'orders'), where('sellerUid', '==', uid), limit(40)),
      (snap) => {
        sellerOrders = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuOrder, 'id'>) }));
        syncOrders();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    // Subscriptions
    const subsQuery = isAdminOrDelegate
      ? query(collection(db, 'subscriptions'), limit(60))
      : query(collection(db, 'subscriptions'), where('subscriberUid', '==', uid), limit(40));
    const unsubSubs = onSnapshot(
      subsQuery,
      (snap) => {
        setSubscriptions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserSubscription, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptions')
    );

    // Scoped queries for logs, reports, APIs, operations
    let provLogs: ServiceLog[] = [];
    let clientLogs: ServiceLog[] = [];
    const syncLogs = () => {
      const merged = new Map<string, ServiceLog>();
      [...provLogs, ...clientLogs].forEach((l) => merged.set(l.id, l));
      setServiceLogs(Array.from(merged.values()));
    };
    const unsubProvLogs = onSnapshot(
      isAdminOrDelegate
        ? query(collection(db, 'service_logs'), limit(50))
        : query(collection(db, 'service_logs'), where('providerUid', '==', uid), limit(40)),
      (snap) => {
        provLogs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceLog, 'id'>) }));
        syncLogs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'service_logs')
    );
    const unsubClientLogs = onSnapshot(
      query(collection(db, 'service_logs'), where('clientUid', '==', uid), limit(40)),
      (snap) => {
        clientLogs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceLog, 'id'>) }));
        syncLogs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'service_logs')
    );

    const reportsQuery = isAdminOrDelegate
      ? query(collection(db, 'reports'), limit(50))
      : query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(50));
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        setReports(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceReport, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    const apisQuery = isAdminOrDelegate
      ? query(collection(db, 'almodear_apis'), limit(30))
      : query(collection(db, 'almodear_apis'), where('ownerUid', '==', uid), limit(30));
    const unsubApis = onSnapshot(
      apisQuery,
      (snap) => {
        setApis(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlmodearApiEndpoint, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'almodear_apis')
    );

    const opsQuery = isAdminOrDelegate
      ? query(collection(db, 'api_operations'), limit(80))
      : query(collection(db, 'api_operations'), where('ownerUid', '==', uid), limit(80));
    const unsubOps = onSnapshot(
      opsQuery,
      (snap) => {
        setApiOperations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ApiOperationRecord, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'api_operations')
    );

    // P2P Exchange Trades (buyer + seller merged, or all for admin)
    let buyerTrades: ExchangeTrade[] = [];
    let sellerTrades: ExchangeTrade[] = [];
    const syncTrades = () => {
      const merged = new Map<string, ExchangeTrade>();
      [...buyerTrades, ...sellerTrades].forEach((t) => merged.set(t.id, t));
      setExchangeTrades(Array.from(merged.values()));
    };
    const unsubBuyerTrades = onSnapshot(
      isAdminOrDelegate
        ? query(collection(db, 'exchange_trades'), limit(60))
        : query(collection(db, 'exchange_trades'), where('buyerUid', '==', uid), limit(40)),
      (snap) => {
        buyerTrades = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExchangeTrade, 'id'>),
        }));
        syncTrades();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'exchange_trades')
    );
    const unsubSellerTrades = onSnapshot(
      query(collection(db, 'exchange_trades'), where('sellerUid', '==', uid), limit(40)),
      (snap) => {
        sellerTrades = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExchangeTrade, 'id'>),
        }));
        syncTrades();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'exchange_trades')
    );

    // Saved Payment Batches
    const batchesQuery = isAdminOrDelegate
      ? query(collection(db, 'payment_batches'), limit(50))
      : query(collection(db, 'payment_batches'), where('ownerUid', '==', uid), limit(30));
    const unsubBatches = onSnapshot(
      batchesQuery,
      (snap) => {
        setSavedBatches(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentBatch, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payment_batches')
    );

    // Associations
    const unsubAssociations = onSnapshot(
      query(collection(db, 'associations'), where('leaderUid', '!=', ''), limit(50)),
      (snap) => {
        setAssociations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Association, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'associations')
    );

    // Delivery Requests (buyer + carrier + seller merged cleanly so rules pass)
    let buyerDeliveries: DeliveryRequest[] = [];
    let carrierDeliveries: DeliveryRequest[] = [];
    let sellerDeliveries: DeliveryRequest[] = [];
    const syncDeliveries = () => {
      const merged = new Map<string, DeliveryRequest>();
      [...buyerDeliveries, ...carrierDeliveries, ...sellerDeliveries].forEach((d) =>
        merged.set(d.id, d)
      );
      setDeliveries(Array.from(merged.values()));
    };
    const unsubBuyerDeliveries = onSnapshot(
      isAdminOrDelegate
        ? query(collection(db, 'delivery_requests'), limit(60))
        : query(collection(db, 'delivery_requests'), where('buyerUid', '==', uid), limit(40)),
      (snap) => {
        buyerDeliveries = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DeliveryRequest, 'id'>),
        }));
        syncDeliveries();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'delivery_requests')
    );
    const unsubCarrierDeliveries = onSnapshot(
      query(collection(db, 'delivery_requests'), where('carrierUid', '==', uid), limit(40)),
      (snap) => {
        carrierDeliveries = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DeliveryRequest, 'id'>),
        }));
        syncDeliveries();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'delivery_requests')
    );
    const unsubSellerDeliveries = onSnapshot(
      query(collection(db, 'delivery_requests'), where('sellerUid', '==', uid), limit(40)),
      (snap) => {
        sellerDeliveries = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DeliveryRequest, 'id'>),
        }));
        syncDeliveries();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'delivery_requests')
    );

    return () => {
      unsubUser();
      unsubMembers();
      unsubDelegates();
      unsubVotes();
      unsubExemptions();
      unsubPics();
      unsubWealth();
      unsubGrants();
      unsubSentMsgs();
      unsubRecvMsgs();
      unsubBuyerOrders();
      unsubSellerOrders();
      unsubSubs();
      unsubProvLogs();
      unsubClientLogs();
      unsubReports();
      unsubApis();
      unsubOps();
      unsubBuyerTrades();
      unsubSellerTrades();
      unsubBatches();
      unsubAssociations();
      unsubBuyerDeliveries();
      unsubCarrierDeliveries();
      unsubSellerDeliveries();
    };
  }, [authReady, uid, isAdminOrDelegate]);

  // Admin-only successor doc read
  useEffect(() => {
    if (!authReady || !uid || !isAdminOrDelegate) return;
    getDoc(doc(db, 'governance', 'successor'))
      .then((snap) => {
        if (snap.exists()) {
          setSuccessorConfig(snap.data() as GovernanceSuccessor);
        }
      })
      .catch(() => {
        // ignore if not yet created
      });
  }, [authReady, uid, isAdminOrDelegate]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  // Profile & Ad Update
  const handleUpdateProfile = async (updates: Partial<UserProfile>) => {
    if (!userProfile || isAccountRestricted) return;
    try {
      const cleanPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      const allowedKeys: (keyof UserProfile)[] = [
        'displayName',
        'nationality',
        'country',
        'city',
        'district',
        'dailyWorkingHours',
        'publicContact',
        'socialLink',
        'serviceProfile',
        'adTitle',
        'adDescription',
        'adMediaUrl',
        'adMediaType',
      ];
      for (const k of allowedKeys) {
        if (updates[k] !== undefined) {
          cleanPayload[k] = updates[k];
        }
      }
      await updateDoc(doc(db, 'users', userProfile.uid), cleanPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  // Actions
  const handleCreateListing = async (
    payload: Omit<NetworkListing, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!firebaseUser || isAccountRestricted) return;
    try {
      await addDoc(collection(db, 'listings'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'listings');
    }
  };

  const handleDeleteListing = async (listingId: string) => {
    if (listingId.startsWith('seed_')) return;
    try {
      await deleteDoc(doc(db, 'listings', listingId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `listings/${listingId}`);
    }
  };

  const handleToggleListingOnline = async (listing: NetworkListing) => {
    if (listing.id.startsWith('seed_')) return;
    try {
      await updateDoc(doc(db, 'listings', listing.id), {
        isOnline: !listing.isOnline,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `listings/${listing.id}`);
    }
  };

  const handleToggleUserOnline = async () => {
    if (!userProfile || isAccountRestricted) return;
    try {
      await updateDoc(doc(db, 'users', userProfile.uid), {
        isOnline: !userProfile.isOnline,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  const handleUpdateWeeklyAvailability = async (hours: number) => {
    if (!userProfile || isAccountRestricted) return;
    const numeric = Number.isFinite(hours) ? hours : userProfile.availabilityHoursPerWeek ?? 20;
    const clamped = Math.max(0, Math.min(168, numeric));
    try {
      await updateDoc(doc(db, 'users', userProfile.uid), {
        availabilityHoursPerWeek: clamped,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  const handleLogAvailabilityBlock = async (minutes: number, idleMinutes: number) => {
    if (!userProfile || isAccountRestricted) return;
    try {
      const batch = writeBatch(db);
      const logRef = doc(collection(db, 'service_logs'));
      batch.set(logRef, {
        providerUid: userProfile.uid,
        providerAlmodearUid: userProfile.almodearUid,
        providerName: userProfile.displayName,
        clientUid: userProfile.uid,
        clientAlmodearUid: userProfile.almodearUid,
        clientName: 'Available Network Pool',
        listingTitle: 'Availability Shift',
        logType: 'availability',
        durationMinutes: minutes,
        demandTier: 'easy',
        usdEquivalent: 0,
        retirementBonusMinutes: 0,
        status: 'completed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', userProfile.uid), {
        totalAvailableMinutes: userProfile.totalAvailableMinutes + minutes,
        idleAvailableMinutes: userProfile.idleAvailableMinutes + idleMinutes,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'service_logs');
    }
  };

  const handleLogClientSession = async (params: {
    role: 'provider' | 'client';
    partnerUid: string;
    partnerAlmodearUid: string;
    partnerName: string;
    listingTitle: string;
    durationMinutes: number;
    demandTier: DemandTier;
    logType: 'client_session' | 'p2p_payment' | 'c2p_payment';
  }) => {
    if (!userProfile || isAccountRestricted) return;
    if (
      params.partnerUid === userProfile.uid ||
      params.partnerAlmodearUid === userProfile.almodearUid
    ) {
      return;
    }

    const hours = params.durationMinutes / 60;
    const usdEq = hours * getTierUsdRate(params.demandTier, hourRates);
    const bonusMins =
      params.role === 'provider'
        ? params.demandTier === 'hard'
          ? params.durationMinutes
          : params.demandTier === 'medium'
            ? Math.round(params.durationMinutes * 0.25)
            : 0
        : 0;

    const providerUid = params.role === 'provider' ? userProfile.uid : params.partnerUid;
    const clientUid = params.role === 'client' ? userProfile.uid : params.partnerUid;

    try {
      const batch = writeBatch(db);
      const logRef = doc(collection(db, 'service_logs'));
      batch.set(logRef, {
        providerUid,
        providerAlmodearUid:
          params.role === 'provider' ? userProfile.almodearUid : params.partnerAlmodearUid,
        providerName: params.role === 'provider' ? userProfile.displayName : params.partnerName,
        clientUid,
        clientAlmodearUid:
          params.role === 'client' ? userProfile.almodearUid : params.partnerAlmodearUid,
        clientName: params.role === 'client' ? userProfile.displayName : params.partnerName,
        listingTitle: params.listingTitle,
        logType: params.logType,
        durationMinutes: params.durationMinutes,
        demandTier: params.demandTier,
        usdEquivalent: Number(usdEq.toFixed(2)),
        retirementBonusMinutes: bonusMins,
        status: 'completed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (params.role === 'provider') {
        batch.update(doc(db, 'users', userProfile.uid), {
          clientsServedCount: userProfile.clientsServedCount + 1,
          earnedHours: Number((userProfile.earnedHours + hours).toFixed(2)),
          retirementBonusHours: Number(
            (userProfile.retirementBonusHours + bonusMins / 60).toFixed(2)
          ),
          totalAvailableMinutes: userProfile.totalAvailableMinutes + params.durationMinutes,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(doc(db, 'users', userProfile.uid), {
          servicesReceivedCount: userProfile.servicesReceivedCount + 1,
          receivedHours: Number((userProfile.receivedHours + hours).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'service_logs');
    }
  };

  // Menu Items, Orders & Subscriptions
  const handleCreateMenuItem = async (params: {
    kind: 'service' | 'product';
    title: string;
    specification: string;
    mediaUrl: string;
    mediaType: MediaType;
    priceHours: number;
    demandTier: DemandTier;
    inventory: number;
    allowInstallments: boolean;
    installmentCount: number;
    subscriptionInterval: 'none' | 'monthly' | 'yearly';
  }) => {
    if (!userProfile || isAccountRestricted) return;
    let nextItemNum = 4;
    try {
      const counterRef = doc(db, 'counters', 'menu_item');
      nextItemNum = await runTransaction(db, async (tx) => {
        const snap = await tx.get(counterRef);
        const prev = snap.exists() ? Number(snap.data().lastNumber || 3) : 3;
        const next = Math.max(4, prev + 1);
        tx.set(counterRef, { lastNumber: next });
        return next;
      });
    } catch {
      nextItemNum = Math.floor(Date.now() % 100000);
    }

    try {
      await addDoc(collection(db, 'menu_items'), {
        itemNumber: formatSequentialItemNumber(nextItemNum),
        ownerUid: userProfile.uid,
        ownerAlmodearUid: userProfile.almodearUid,
        ownerName: userProfile.displayName,
        kind: params.kind,
        title: params.title,
        specification: params.specification,
        mediaUrl: params.mediaUrl,
        mediaType: params.mediaType,
        priceHours: params.priceHours,
        demandTier: params.demandTier,
        inventory: params.inventory,
        salesCount: 0,
        allowInstallments: params.allowInstallments,
        installmentCount: params.installmentCount,
        subscriptionInterval: params.subscriptionInterval,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'menu_items');
    }
  };

  const handleUpdateMenuItem = async (
    itemId: string,
    updates: Partial<
      Pick<
        MenuItem,
        | 'title'
        | 'specification'
        | 'mediaUrl'
        | 'mediaType'
        | 'priceHours'
        | 'demandTier'
        | 'inventory'
        | 'allowInstallments'
        | 'installmentCount'
        | 'subscriptionInterval'
      >
    >
  ) => {
    if (!userProfile || itemId.startsWith('seed_')) return;
    try {
      await updateDoc(doc(db, 'menu_items', itemId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `menu_items/${itemId}`);
    }
  };

  const handlePlaceOrder = async (params: {
    item: MenuItem;
    quantity: number;
    paymentMode: 'one_time' | 'installment' | 'subscription';
    dailyInstallmentHours: number;
    usdEquivalent: number;
  }) => {
    if (!userProfile || isAccountRestricted) return;
    if (params.item.ownerUid === userProfile.uid) return;

    const totalHours = Number((params.item.priceHours * params.quantity).toFixed(2));
    try {
      const batch = writeBatch(db);
      const orderRef = doc(collection(db, 'orders'));
      batch.set(orderRef, {
        itemId: params.item.id,
        itemNumber: params.item.itemNumber,
        itemTitle: params.item.title,
        itemSpecification: params.item.specification || '',
        quantity: params.quantity,
        buyerUid: userProfile.uid,
        buyerAlmodearUid: userProfile.almodearUid,
        buyerName: userProfile.displayName,
        sellerUid: params.item.ownerUid,
        sellerAlmodearUid: params.item.ownerAlmodearUid,
        sellerName: params.item.ownerName || params.item.ownerAlmodearUid,
        paymentMode: params.paymentMode,
        totalHours,
        paidHours: params.paymentMode === 'one_time' ? totalHours : params.dailyInstallmentHours,
        dailyInstallmentHours: params.dailyInstallmentHours,
        usdEquivalent: params.usdEquivalent,
        status: 'awaiting_confirmation',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!params.item.id.startsWith('seed_')) {
        batch.update(doc(db, 'menu_items', params.item.id), {
          inventory: Math.max(0, params.item.inventory - params.quantity),
          salesCount: params.item.salesCount + params.quantity,
          updatedAt: serverTimestamp(),
        });
      }

      if (params.paymentMode === 'subscription') {
        const subRef = doc(collection(db, 'subscriptions'));
        const interval =
          params.item.subscriptionInterval === 'yearly' ? 'yearly' : 'monthly';
        batch.set(subRef, {
          subscriberUid: userProfile.uid,
          subscriberAlmodearUid: userProfile.almodearUid,
          subscriberName: userProfile.displayName,
          providerUid: params.item.ownerUid,
          providerAlmodearUid: params.item.ownerAlmodearUid,
          providerName: params.item.ownerName || params.item.ownerAlmodearUid,
          itemNumber: params.item.itemNumber,
          title: params.item.title,
          interval,
          hoursPerCycle: totalHours,
          dailyObligationHours: params.dailyInstallmentHours,
          nextDueDate: new Date(
            Date.now() + (interval === 'yearly' ? 365 : 30) * 86400000
          )
            .toISOString()
            .slice(0, 10),
          status: 'active',
          isPlatformFee: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'users', userProfile.uid), {
        receivedHours: Number((userProfile.receivedHours + totalHours).toFixed(2)),
        servicesReceivedCount: userProfile.servicesReceivedCount + 1,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      if (params.item.id.startsWith('seed_')) {
        setMenuItems((prev) =>
          prev.map((m) =>
            m.id === params.item.id
              ? {
                  ...m,
                  inventory: Math.max(0, m.inventory - params.quantity),
                  salesCount: m.salesCount + params.quantity,
                }
              : m
          )
        );
      }

      // Sync with backend order payment log
      void getAlmodearAuthHeaders(userProfile.almodearUid)
        .then((headers) =>
          fetch(`/api/almodear/${userProfile.almodearUid}/order-payment`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              actorName: userProfile.displayName,
              targetAlmodearUid: params.item.ownerAlmodearUid,
              targetName: params.item.ownerName || params.item.ownerAlmodearUid,
              itemNumber: params.item.itemNumber,
              itemTitle: params.item.title,
              itemCount: params.quantity,
              paymentMode: params.paymentMode,
              hoursAmount: totalHours,
              usdValue: params.usdEquivalent,
            }),
          })
        )
        .catch(() => undefined);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders');
    }
  };

  const handleConfirmOrder = async (order: MenuOrder) => {
    if (!userProfile || order.buyerUid !== userProfile.uid) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'confirmed',
        paidHours: order.totalHours,
        updatedAt: serverTimestamp(),
      });
      void getAlmodearAuthHeaders(userProfile.almodearUid)
        .then((headers) =>
          fetch(`/api/almodear/${userProfile.almodearUid}/order-confirmation`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              actorName: userProfile.displayName,
              orderId: order.id,
              itemNumber: order.itemNumber,
              itemTitle: order.itemTitle,
              itemCount: order.quantity,
              targetAlmodearUid: order.sellerAlmodearUid,
              targetName: order.sellerName,
            }),
          })
        )
        .catch(() => undefined);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleActivatePlatformFeeSub = async () => {
    if (!userProfile || isAccountRestricted) return;
    const feeHours = hourRates.platformMonthlyFeeHours ?? 4;
    try {
      await addDoc(collection(db, 'subscriptions'), {
        subscriberUid: userProfile.uid,
        subscriberAlmodearUid: userProfile.almodearUid,
        subscriberName: userProfile.displayName,
        providerUid: 'almodear_platform',
        providerAlmodearUid: 'ALM-PLATFORM',
        providerName: 'Almodear Network',
        title: `Almodear Platform Fee (${feeHours}h/month)`,
        interval: 'monthly',
        hoursPerCycle: feeHours,
        dailyObligationHours: Number((feeHours / 30).toFixed(2)),
        nextDueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        status: 'active',
        isPlatformFee: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subscriptions');
    }
  };

  const handleCancelSubscription = async (sub: UserSubscription) => {
    if (!userProfile || sub.subscriberUid !== userProfile.uid) return;
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        status: 'cancel_at_next_due',
        updatedAt: serverTimestamp(),
      });
      void getAlmodearAuthHeaders(userProfile.almodearUid)
        .then((headers) =>
          fetch(`/api/almodear/${userProfile.almodearUid}/subscriptions/${sub.id}/cancel`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              actorName: userProfile.displayName,
              title: sub.title,
              nextDueDate: sub.nextDueDate,
            }),
          })
        )
        .catch(() => undefined);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
    }
  };

  // Messaging & Mute
  const handleSendMessage = async (params: {
    recipientUid: string;
    recipientAlmodearUid: string;
    recipientName: string;
    body: string;
  }) => {
    if (!userProfile || isAccountRestricted) return;
    if (params.recipientUid === userProfile.uid) return;
    try {
      await addDoc(collection(db, 'messages'), {
        senderUid: userProfile.uid,
        senderAlmodearUid: userProfile.almodearUid,
        senderName: userProfile.displayName,
        recipientUid: params.recipientUid,
        recipientAlmodearUid: params.recipientAlmodearUid,
        recipientName: params.recipientName,
        body: params.body,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'messages');
    }
  };

  const handleToggleMuteUid = async (targetUid: string) => {
    if (!userProfile) return;
    const current = userProfile.mutedUids || [];
    const next = current.includes(targetUid)
      ? current.filter((id) => id !== targetUid)
      : [...current, targetUid].slice(0, 30);
    try {
      await updateDoc(doc(db, 'users', userProfile.uid), {
        mutedUids: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  // Live photo capture -> update profile + immutable picture_history entry
  const handleSaveLivePhoto = async (photoDataUrl: string) => {
    if (!userProfile) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', userProfile.uid), {
        livePhotoDataUrl: photoDataUrl,
        verificationStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
      const historyRef = doc(collection(db, 'picture_history'));
      batch.set(historyRef, {
        uid: userProfile.uid,
        almodearUid: userProfile.almodearUid,
        displayName: userProfile.displayName,
        photoDataUrl,
        capturedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'picture_history');
    }
  };

  const handleSaveWealthSuccessors = async (plan: {
    absenceMonths: number;
    successors: WealthSuccessorRecipient[];
  }) => {
    if (!userProfile) return;
    try {
      await setDoc(doc(db, 'wealth_successors', userProfile.uid), {
        ownerUid: userProfile.uid,
        ownerAlmodearUid: userProfile.almodearUid,
        absenceMonths: plan.absenceMonths,
        successors: plan.successors,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `wealth_successors/${userProfile.uid}`);
    }
  };

  const handleRequestVideoCall = async () => {
    if (!userProfile) return;
    try {
      await updateDoc(doc(db, 'users', userProfile.uid), {
        verificationStatus: 'video_call_requested',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  const handleSubmitExemption = async (reason: string, evidenceSummary: string) => {
    if (!userProfile) return;
    try {
      await addDoc(collection(db, 'exemptions'), {
        requesterUid: userProfile.uid,
        requesterAlmodearUid: userProfile.almodearUid,
        requesterName: userProfile.displayName,
        reason,
        evidenceSummary,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'exemptions');
    }
  };

  const handleSubmitWitnessStatement = async (exemptionId: string, statement: string) => {
    if (!userProfile) return;
    try {
      await updateDoc(doc(db, 'exemptions', exemptionId), {
        witnessUid: userProfile.uid,
        witnessAlmodearUid: userProfile.almodearUid,
        witnessName: userProfile.displayName,
        witnessStatement: statement,
        status: 'witnessed',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exemptions/${exemptionId}`);
    }
  };

  const handleSubmitReport = async (params: {
    targetUid: string;
    targetAlmodearUid: string;
    targetName: string;
    reason: string;
    requestedDeductionHours: number;
    roleContext: 'client_to_provider' | 'provider_to_client';
  }) => {
    if (!userProfile) return;
    try {
      await addDoc(collection(db, 'reports'), {
        reporterUid: userProfile.uid,
        reporterAlmodearUid: userProfile.almodearUid,
        reporterName: userProfile.displayName,
        targetUid: params.targetUid,
        targetAlmodearUid: params.targetAlmodearUid,
        targetName: params.targetName,
        reason: params.reason,
        requestedDeductionHours: params.requestedDeductionHours,
        roleContext: params.roleContext,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reports');
    }
  };

  // Admin Actions
  const handleSaveHourRates = async (rates: HourRatesConfig) => {
    if (!userProfile) return;
    const sanitized: HourRatesConfig = {
      closedUsd: Number.isFinite(Number(rates.closedUsd)) ? Math.max(0, Number(rates.closedUsd)) : hourRates.closedUsd,
      easyUsd: Number.isFinite(Number(rates.easyUsd)) ? Math.max(0, Number(rates.easyUsd)) : hourRates.easyUsd,
      mediumUsd: Number.isFinite(Number(rates.mediumUsd)) ? Math.max(0, Number(rates.mediumUsd)) : hourRates.mediumUsd,
      hardUsd: Number.isFinite(Number(rates.hardUsd)) ? Math.max(0, Number(rates.hardUsd)) : hourRates.hardUsd,
      platformMonthlyFeeHours: Number.isFinite(Number(rates.platformMonthlyFeeHours))
        ? Math.max(0, Number(rates.platformMonthlyFeeHours))
        : (hourRates.platformMonthlyFeeHours ?? 4),
    };
    try {
      await setDoc(doc(db, 'config', 'rates'), {
        ...sanitized,
        updatedBy: userProfile.uid,
        updatedAt: serverTimestamp(),
      });
      setHourRates(sanitized);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/rates');
    }
  };

  const handleSaveDelegate = async (params: {
    uid: string;
    almodearUid: string;
    displayName: string;
    email: string;
    permissions: AdminPermission[];
  }) => {
    try {
      await setDoc(doc(db, 'admins', params.uid), {
        uid: params.uid,
        almodearUid: params.almodearUid,
        displayName: params.displayName,
        email: params.email,
        permissions: params.permissions,
        isPrimaryAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${params.uid}`);
    }
  };

  const handleVoteCeo = async (candidateUid: string, candidateName: string) => {
    if (!userProfile) return;
    try {
      await setDoc(doc(db, 'ceo_votes', userProfile.uid), {
        voterUid: userProfile.uid,
        voterName: userProfile.displayName,
        candidateUid,
        candidateName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ceo_votes/${userProfile.uid}`);
    }
  };

  const handleSaveSuccessor = async (successor: GovernanceSuccessor) => {
    if (!userProfile) return;
    try {
      await setDoc(doc(db, 'governance', 'successor'), {
        ...successor,
        updatedBy: userProfile.uid,
        updatedAt: serverTimestamp(),
      });
      setSuccessorConfig(successor);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'governance/successor');
    }
  };

  const handleVerifyMember = async (
    targetUid: string,
    status: 'verified' | 'unverified' | 'video_call_requested'
  ) => {
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        verificationStatus: status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleUpdateMemberStatus = async (params: {
    uid: string;
    accountStatus: 'active' | 'blocked' | 'frozen';
    freezeUntil?: string;
    fraudFlag?: boolean;
    fraudNote?: string;
  }) => {
    try {
      const updates: Record<string, unknown> = {
        accountStatus: params.accountStatus,
        updatedAt: serverTimestamp(),
      };
      if (params.freezeUntil !== undefined) updates.freezeUntil = params.freezeUntil;
      if (params.fraudFlag !== undefined) updates.fraudFlag = params.fraudFlag;
      if (params.fraudNote !== undefined) updates.fraudNote = params.fraudNote;
      await updateDoc(doc(db, 'users', params.uid), updates);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${params.uid}`);
    }
  };

  const handleIssueGrant = async (params: {
    targetUid: string;
    targetAlmodearUid: string;
    targetName: string;
    grantType: 'one_time' | 'monthly';
    hoursAmount: number;
    endDate?: string;
    note?: string;
  }) => {
    if (!userProfile) return;
    try {
      const batch = writeBatch(db);
      const grantRef = doc(collection(db, 'grants'));
      batch.set(grantRef, {
        targetUid: params.targetUid,
        targetAlmodearUid: params.targetAlmodearUid,
        targetName: params.targetName,
        grantType: params.grantType,
        hoursAmount: params.hoursAmount,
        usdEquivalent: Number((params.hoursAmount * hourRates.mediumUsd).toFixed(2)),
        ...(params.endDate ? { endDate: params.endDate } : {}),
        ...(params.note ? { note: params.note } : {}),
        status: 'active',
        grantedBy: userProfile.uid,
        createdAt: serverTimestamp(),
      });

      const targetMember = members.find((m) => m.uid === params.targetUid);
      if (targetMember) {
        batch.update(doc(db, 'users', params.targetUid), {
          earnedHours: Number(((targetMember.earnedHours || 0) + params.hoursAmount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'grants');
    }
  };

  const handleCancelGrant = async (grantId: string) => {
    try {
      await updateDoc(doc(db, 'grants', grantId), { status: 'cancelled' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `grants/${grantId}`);
    }
  };

  const handleResolveReport = async (report: ServiceReport, approve: boolean) => {
    try {
      await updateDoc(doc(db, 'reports', report.id), {
        status: approve ? 'approved' : 'rejected',
        updatedAt: serverTimestamp(),
      });
      if (approve) {
        const targetSnap = await getDoc(doc(db, 'users', report.targetUid));
        if (targetSnap.exists()) {
          const targetData = targetSnap.data() as UserProfile;
          await updateDoc(doc(db, 'users', report.targetUid), {
            deductedHours: Number(
              ((targetData.deductedHours || 0) + report.requestedDeductionHours).toFixed(2)
            ),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
    }
  };

  const handleResolveExemption = async (claim: ExemptionClaim, approve: boolean) => {
    try {
      await updateDoc(doc(db, 'exemptions', claim.id), {
        status: approve ? 'approved' : 'rejected',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exemptions/${claim.id}`);
    }
  };

  // Almodear API Actions
  const handleCreateApi = async (params: {
    label: string;
    webhookUrl: string;
    enabledOperations: ApiOperationType[];
  }): Promise<AlmodearApiEndpoint> => {
    if (!userProfile) {
      throw new Error('Authentication required');
    }
    const token = generateSecureApiKeyToken();
    const docData = {
      ownerUid: userProfile.uid,
      ownerAlmodearUid: userProfile.almodearUid,
      ownerName: userProfile.displayName,
      label: params.label,
      apiKeyToken: token,
      webhookUrl: params.webhookUrl,
      enabledOperations: params.enabledOperations,
      status: 'active' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, 'almodear_apis'), docData);
    void getAlmodearAuthHeaders(userProfile.almodearUid)
      .then((headers) =>
        fetch(`/api/almodear/${userProfile.almodearUid}/tokens`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ apiKeyToken: token }),
        })
      )
      .catch(() => undefined);
    return {
      id: docRef.id,
      ...docData,
      createdAt: undefined,
      updatedAt: undefined,
    };
  };

  const handleRecordApiOperation = async (op: Omit<ApiOperationRecord, 'id' | 'createdAt'>) => {
    try {
      const payload: Record<string, unknown> = {
        apiId: op.apiId,
        ownerUid: op.ownerUid,
        actorUid: op.actorUid,
        actorAlmodearUid: op.actorAlmodearUid,
        actorName: op.actorName,
        operationType: op.operationType,
        payloadSummary: op.payloadSummary,
        status: op.status,
        createdAt: serverTimestamp(),
      };
      if (op.targetAlmodearUid) payload.targetAlmodearUid = op.targetAlmodearUid;
      if (op.targetName) payload.targetName = op.targetName;
      if (op.itemNumber) payload.itemNumber = op.itemNumber;
      if (op.itemTitle) payload.itemTitle = op.itemTitle;
      if (op.itemCount !== undefined) payload.itemCount = op.itemCount;
      await addDoc(collection(db, 'api_operations'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'api_operations');
    }
  };

  // P2P Almodear Exchange Handlers (strict seller confirmation escrow)
  const handleCreateExchangeOffer = async (params: {
    hoursForSale: number;
    pricePerHour: number;
    currency: ExchangeCurrency;
    paymentMethod: string;
    paymentDetails: string;
  }) => {
    if (!userProfile || isAccountRestricted) return;
    const cleanMethod = params.paymentMethod.trim().length >= 2
      ? params.paymentMethod.trim()
      : 'Bank Transfer';
    try {
      await addDoc(collection(db, 'exchange_offers'), {
        sellerUid: userProfile.uid,
        sellerAlmodearUid: userProfile.almodearUid,
        sellerName: userProfile.displayName,
        hoursForSale: params.hoursForSale,
        hoursRemaining: params.hoursForSale,
        pricePerHour: params.pricePerHour,
        currency: params.currency,
        paymentMethod: cleanMethod,
        ...(params.paymentDetails.trim()
          ? { paymentDetails: params.paymentDetails.trim() }
          : {}),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'exchange_offers');
    }
  };

  const handleToggleExchangeOfferStatus = async (offer: ExchangeOffer) => {
    if (!userProfile || offer.sellerUid !== userProfile.uid || offer.status === 'completed') return;
    if (offer.id.startsWith('seed_')) return;
    try {
      await updateDoc(doc(db, 'exchange_offers', offer.id), {
        status: offer.status === 'paused' ? 'open' : 'paused',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exchange_offers/${offer.id}`);
    }
  };

  const handleDeleteExchangeOffer = async (offerId: string) => {
    if (!userProfile || offerId.startsWith('seed_')) return;
    try {
      await deleteDoc(doc(db, 'exchange_offers', offerId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `exchange_offers/${offerId}`);
    }
  };

  const handleCreateExchangeTrade = async (params: {
    offer: ExchangeOffer;
    hoursAmount: number;
  }) => {
    if (!userProfile || isAccountRestricted) return;
    if (
      params.offer.sellerUid === userProfile.uid ||
      params.offer.sellerAlmodearUid === userProfile.almodearUid
    ) {
      return;
    }
    const moneyAmount = Number((params.hoursAmount * params.offer.pricePerHour).toFixed(2));
    try {
      await addDoc(collection(db, 'exchange_trades'), {
        offerId: params.offer.id,
        sellerUid: params.offer.sellerUid,
        sellerAlmodearUid: params.offer.sellerAlmodearUid,
        sellerName: params.offer.sellerName,
        buyerUid: userProfile.uid,
        buyerAlmodearUid: userProfile.almodearUid,
        buyerName: userProfile.displayName,
        hoursAmount: params.hoursAmount,
        pricePerHour: params.offer.pricePerHour,
        moneyAmount,
        currency: params.offer.currency,
        paymentMethod: params.offer.paymentMethod,
        buyerMarkedPaid: false,
        sellerConfirmedMoney: false,
        status: 'awaiting_money',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'exchange_trades');
    }
  };

  const handleBuyerMarkMoneySent = async (trade: ExchangeTrade, paymentReference: string) => {
    if (!userProfile || trade.buyerUid !== userProfile.uid || trade.status !== 'awaiting_money') {
      return;
    }
    try {
      await updateDoc(doc(db, 'exchange_trades', trade.id), {
        buyerMarkedPaid: true,
        paymentReference: paymentReference.slice(0, 240),
        status: 'money_sent',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exchange_trades/${trade.id}`);
    }
  };

  const handleSellerConfirmMoneyReceived = async (trade: ExchangeTrade) => {
    if (
      !userProfile ||
      trade.sellerUid !== userProfile.uid ||
      (trade.status !== 'awaiting_money' && trade.status !== 'money_sent')
    ) {
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'exchange_trades', trade.id), {
        sellerConfirmedMoney: true,
        status: 'completed',
        updatedAt: serverTimestamp(),
      });

      if (!trade.offerId.startsWith('seed_')) {
        const offerRef = doc(db, 'exchange_offers', trade.offerId);
        const offerSnap = await getDoc(offerRef);
        if (offerSnap.exists()) {
          const offerData = offerSnap.data() as ExchangeOffer;
          if (offerData.status !== 'completed') {
            const nextRem = Math.max(
              0,
              Number((offerData.hoursRemaining - trade.hoursAmount).toFixed(2))
            );
            batch.update(offerRef, {
              hoursRemaining: nextRem,
              status: nextRem <= 0 ? 'completed' : offerData.status,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await batch.commit();

      if (trade.offerId.startsWith('seed_')) {
        setExchangeOffers((prev) =>
          prev.map((o) => {
            if (o.id !== trade.offerId) return o;
            const nextRem = Math.max(0, Number((o.hoursRemaining - trade.hoursAmount).toFixed(2)));
            return {
              ...o,
              hoursRemaining: nextRem,
              status: nextRem <= 0 ? 'completed' : o.status,
            };
          })
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `exchange_trades/${trade.id}`);
    }
  };

  const handleCancelExchangeTrade = async (trade: ExchangeTrade) => {
    if (
      !userProfile ||
      trade.status !== 'awaiting_money' ||
      (trade.buyerUid !== userProfile.uid && trade.sellerUid !== userProfile.uid)
    ) {
      return;
    }
    try {
      await updateDoc(doc(db, 'exchange_trades', trade.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exchange_trades/${trade.id}`);
    }
  };

  // Savable Batch Payments (Investors & Association Associates)
  const handleSaveBatch = async (params: {
    batchId?: string;
    title: string;
    associationId?: string;
    totalHours: number;
    recipients: PaymentBatchRecipient[];
  }): Promise<string | void> => {
    if (!userProfile || isAccountRestricted) return;
    try {
      if (params.batchId) {
        await updateDoc(doc(db, 'payment_batches', params.batchId), {
          title: params.title,
          totalHours: params.totalHours,
          recipients: params.recipients,
          updatedAt: serverTimestamp(),
        });
        return params.batchId;
      }
      const ref = await addDoc(collection(db, 'payment_batches'), {
        ownerUid: userProfile.uid,
        ownerAlmodearUid: userProfile.almodearUid,
        ownerName: userProfile.displayName,
        title: params.title,
        ...(params.associationId ? { associationId: params.associationId } : {}),
        totalHours: params.totalHours,
        recipients: params.recipients,
        executionCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'payment_batches');
    }
  };

  const handleExecuteBatch = async (params: {
    batchId?: string;
    title: string;
    associationId?: string;
    totalHours: number;
    recipients: PaymentBatchRecipient[];
  }) => {
    if (!userProfile || isAccountRestricted) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    try {
      if (params.batchId) {
        const existing = savedBatches.find((b) => b.id === params.batchId);
        await updateDoc(doc(db, 'payment_batches', params.batchId), {
          title: params.title,
          totalHours: params.totalHours,
          recipients: params.recipients,
          executionCount: (existing?.executionCount ?? 0) + 1,
          lastExecutedAt: todayStr,
          updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'payment_batches'), {
          ownerUid: userProfile.uid,
          ownerAlmodearUid: userProfile.almodearUid,
          ownerName: userProfile.displayName,
          title: params.title,
          ...(params.associationId ? { associationId: params.associationId } : {}),
          totalHours: params.totalHours,
          recipients: params.recipients,
          executionCount: 1,
          lastExecutedAt: todayStr,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const externalRecipients = params.recipients.filter(
        (r) => r.uid !== userProfile.uid && Number(r.hours) > 0
      );
      if (externalRecipients.length === 0) return;

      const batch = writeBatch(db);
      let totalOutgoingHours = 0;

      for (const rec of externalRecipients) {
        let remainingMinutes = Math.max(1, Math.round(Number(rec.hours) * 60));
        totalOutgoingHours += Number(rec.hours);
        while (remainingMinutes > 0) {
          const chunkMins = Math.min(1440, remainingMinutes);
          remainingMinutes -= chunkMins;
          const logRef = doc(collection(db, 'service_logs'));
          batch.set(logRef, {
            providerUid: rec.uid,
            providerAlmodearUid: rec.almodearUid,
            providerName: rec.name,
            clientUid: userProfile.uid,
            clientAlmodearUid: userProfile.almodearUid,
            clientName: userProfile.displayName,
            listingId: 'batch_payment',
            listingTitle: params.title.slice(0, 120),
            logType: 'c2p_payment',
            durationMinutes: chunkMins,
            demandTier: 'medium',
            usdEquivalent: Number(((chunkMins / 60) * hourRates.mediumUsd).toFixed(2)),
            retirementBonusMinutes: 0,
            status: 'completed',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.update(doc(db, 'users', userProfile.uid), {
        receivedHours: Number((userProfile.receivedHours + totalOutgoingHours).toFixed(2)),
        servicesReceivedCount: userProfile.servicesReceivedCount + externalRecipients.length,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'payment_batches');
    }
  };

  const handleDeleteBatch = async (batchId: string) => {
    if (!userProfile) return;
    try {
      await deleteDoc(doc(db, 'payment_batches', batchId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `payment_batches/${batchId}`);
    }
  };

  // Logistics & Area Delivery Handlers
  const handleCreateLogisticsService = async (
    payload: Omit<
      LogisticsService,
      'id' | 'providerUid' | 'providerAlmodearUid' | 'providerName' | 'createdAt' | 'updatedAt'
    >
  ) => {
    if (!userProfile || isAccountRestricted) return;
    try {
      await addDoc(collection(db, 'logistics_services'), {
        ...payload,
        providerUid: userProfile.uid,
        providerAlmodearUid: userProfile.almodearUid,
        providerName: userProfile.displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'logistics_services');
    }
  };

  const handleToggleLogisticsOnline = async (service: LogisticsService) => {
    if (!userProfile || service.providerUid !== userProfile.uid) return;
    try {
      await updateDoc(doc(db, 'logistics_services', service.id), {
        isOnline: !service.isOnline,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `logistics_services/${service.id}`);
    }
  };

  const handleDeleteLogisticsService = async (serviceId: string) => {
    if (!userProfile) return;
    try {
      await deleteDoc(doc(db, 'logistics_services', serviceId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `logistics_services/${serviceId}`);
    }
  };

  const handleRequestDelivery = async (order: MenuOrder, service: LogisticsService) => {
    if (!userProfile || isAccountRestricted) return;
    if (service.providerUid === userProfile.uid) return;
    try {
      await addDoc(collection(db, 'delivery_requests'), {
        orderId: order.id,
        itemNumber: order.itemNumber,
        itemTitle: order.itemTitle,
        buyerUid: userProfile.uid,
        buyerAlmodearUid: userProfile.almodearUid,
        buyerName: userProfile.displayName,
        sellerUid: order.sellerUid,
        sellerName: order.sellerName || '',
        serviceId: service.id,
        carrierUid: service.providerUid,
        carrierAlmodearUid: service.providerAlmodearUid,
        carrierName: service.providerName,
        providerType: service.providerType,
        priceHours: service.priceHours,
        district: service.district || '',
        city: service.city || '',
        country: service.country || '',
        buyerPaid: false,
        paymentConfirmedByCarrier: false,
        status: 'requested',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'delivery_requests');
    }
  };

  const handleUpdateDeliveryStatus = async (
    delivery: DeliveryRequest,
    status: 'in_transit' | 'delivered'
  ) => {
    if (!userProfile || delivery.carrierUid !== userProfile.uid) return;
    try {
      await updateDoc(doc(db, 'delivery_requests', delivery.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `delivery_requests/${delivery.id}`);
    }
  };

  const handlePayDelivery = async (delivery: DeliveryRequest) => {
    if (!userProfile || isAccountRestricted || delivery.buyerUid !== userProfile.uid || delivery.buyerPaid) {
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'delivery_requests', delivery.id), {
        buyerPaid: true,
        status: 'payment_sent',
        updatedAt: serverTimestamp(),
      });
      if (delivery.priceHours > 0) {
        batch.update(doc(db, 'users', userProfile.uid), {
          receivedHours: Number((userProfile.receivedHours + delivery.priceHours).toFixed(2)),
          servicesReceivedCount: userProfile.servicesReceivedCount + 1,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `delivery_requests/${delivery.id}`);
    }
  };

  const handleConfirmDeliveryPayment = async (delivery: DeliveryRequest) => {
    if (!userProfile || delivery.carrierUid !== userProfile.uid || delivery.paymentConfirmedByCarrier) {
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'delivery_requests', delivery.id), {
        paymentConfirmedByCarrier: true,
        status: 'completed',
        updatedAt: serverTimestamp(),
      });

      if (delivery.priceHours > 0 && delivery.carrierUid !== delivery.buyerUid) {
        let remainingMinutes = Math.max(1, Math.round(delivery.priceHours * 60));
        while (remainingMinutes > 0) {
          const chunkMins = Math.min(1440, remainingMinutes);
          remainingMinutes -= chunkMins;
          const logRef = doc(collection(db, 'service_logs'));
          batch.set(logRef, {
            providerUid: delivery.carrierUid,
            providerAlmodearUid: delivery.carrierAlmodearUid || userProfile.almodearUid,
            providerName: delivery.carrierName,
            clientUid: delivery.buyerUid,
            clientAlmodearUid: delivery.buyerAlmodearUid || '',
            clientName: delivery.buyerName,
            listingId: 'delivery_payment',
            listingTitle: `Delivery: ${delivery.itemTitle}`.slice(0, 120),
            logType: 'c2p_payment',
            durationMinutes: chunkMins,
            demandTier: 'medium',
            usdEquivalent: Number(((chunkMins / 60) * hourRates.mediumUsd).toFixed(2)),
            retirementBonusMinutes: 0,
            status: 'completed',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'users', userProfile.uid), {
          clientsServedCount: userProfile.clientsServedCount + 1,
          earnedHours: Number((userProfile.earnedHours + delivery.priceHours).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `delivery_requests/${delivery.id}`);
    }
  };

  void getDocs;

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#18191c] text-[#111111] dark:text-[#f6f6f7] transition-colors">
      {/* Demo Key Quota Banner */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 dark:bg-[#2a2314] border-b border-amber-200 dark:border-[#5e4d26] text-amber-900 dark:text-[#fde68a] px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-[#fef3c7] hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {isAccountRestricted && (
        <div className="bg-[#fef2f2] border-b border-[#fecaca] text-[#991b1b] px-4 py-2 text-xs text-center font-semibold">
          Account Status: {userProfile?.accountStatus?.toUpperCase()}
          {userProfile?.accountStatus === 'frozen' && userProfile.freezeUntil
            ? ` until ${userProfile.freezeUntil}`
            : ''}
          . New transactions and listings are paused pending admin review.
        </div>
      )}

      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        userProfile={userProfile}
        isSignedIn={Boolean(firebaseUser)}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onOpenProfile={() => setActiveSection('governance')}
        onSelectProfile={setProfileModalTarget}
      />

      {authError && (
        <div className="px-4 py-2 text-xs bg-[#fef2f2] text-[#991b1b] border-b border-[#fecaca] flex items-center justify-between">
          <span>{authError}</span>
          <button type="button" onClick={() => setAuthError(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        <Navigation
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          desktopCollapsed={desktopSidebarCollapsed}
          onToggleDesktopCollapse={() => setDesktopSidebarCollapsed((c) => !c)}
        />

        <main className="flex-1 min-w-0 overflow-y-auto">
          <Suspense
            fallback={
              <div className="p-8 text-xs font-semibold text-[#6e5c31]">
                Loading workspace section...
              </div>
            }
          >
            {activeSection === 'map' && (
            <MapExplorer
              listings={listings}
              members={mergedMembers}
              hourRates={hourRates}
              theme={theme}
              searchQuery={searchQuery}
              userProfile={userProfile}
              onActionServeOrRequest={(listing) => {
                setSelectedSessionListing(listing);
                setActiveSection('time-accountability');
              }}
              onOpenReportModal={(listing) => {
                setPrefillReportTarget({
                  uid: listing.ownerUid,
                  almodearUid: listing.ownerAlmodearUid,
                  name: listing.ownerName,
                });
                setActiveSection('governance');
              }}
              onOpenSellerMenu={(ownerUid) => {
                setMenuFilterSellerUid(ownerUid);
                setActiveSection('menu-orders');
              }}
              onMessageOwner={(ownerUid, ownerName, ownerAlmodearUid) => {
                setPrefillMessagePeer({
                  uid: ownerUid,
                  almodearUid: ownerAlmodearUid,
                  name: ownerName,
                });
                setActiveSection('messages');
              }}
              onSelectProfile={setProfileModalTarget}
              onNavigateAddListing={() => setActiveSection('supply-demand')}
            />
          )}

          {activeSection === 'supply-demand' && (
            <SupplyDemandView
              listings={listings}
              members={mergedMembers}
              hourRates={hourRates}
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              searchQuery={searchQuery}
              onCreateListing={handleCreateListing}
              onDeleteListing={handleDeleteListing}
              onToggleListingOnline={handleToggleListingOnline}
              onSelectForSession={(listing) => {
                setSelectedSessionListing(listing);
                setActiveSection('time-accountability');
              }}
              onOpenSellerMenu={(ownerUid) => {
                setMenuFilterSellerUid(ownerUid);
                setActiveSection('menu-orders');
              }}
              onMessageOwner={(ownerUid, ownerName, ownerAlmodearUid) => {
                setPrefillMessagePeer({
                  uid: ownerUid,
                  almodearUid: ownerAlmodearUid,
                  name: ownerName,
                });
                setActiveSection('messages');
              }}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'menu-orders' && (
            <MenuOrdersView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              listings={listings}
              hourRates={hourRates}
              menuItems={menuItems}
              orders={orders}
              subscriptions={subscriptions}
              logisticsServices={logisticsServices}
              deliveries={deliveries}
              filterSellerUid={menuFilterSellerUid}
              onClearSellerFilter={() => setMenuFilterSellerUid(null)}
              onCreateMenuItem={handleCreateMenuItem}
              onUpdateMenuItem={handleUpdateMenuItem}
              onPlaceOrder={handlePlaceOrder}
              onConfirmOrder={handleConfirmOrder}
              onRequestDelivery={handleRequestDelivery}
              onPayDelivery={handlePayDelivery}
              onConfirmDeliveryPayment={handleConfirmDeliveryPayment}
              onCancelSubscription={handleCancelSubscription}
              onActivatePlatformFeeSub={handleActivatePlatformFeeSub}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'exchange' && (
            <ExchangeView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              listings={listings}
              offers={exchangeOffers}
              trades={exchangeTrades}
              purchasedHours={purchasedExchangeHours}
              soldHours={soldExchangeHours}
              searchQuery={searchQuery}
              onCreateOffer={handleCreateExchangeOffer}
              onToggleOfferStatus={handleToggleExchangeOfferStatus}
              onDeleteOffer={handleDeleteExchangeOffer}
              onCreateTrade={handleCreateExchangeTrade}
              onBuyerMarkMoneySent={handleBuyerMarkMoneySent}
              onSellerConfirmMoneyReceived={handleSellerConfirmMoneyReceived}
              onCancelTrade={handleCancelExchangeTrade}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'associations' && (
            <AssociationsView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              associations={associations}
              menuItems={menuItems}
              orders={orders}
              onOpenProfitBatch={(params) =>
                setBatchModalConfig({
                  open: true,
                  title: params.title,
                  totalHours: params.totalHours,
                  associationId: params.associationId,
                  recipients: params.recipients,
                })
              }
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'logistics' && (
            <LogisticsView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              associations={associations}
              logisticsServices={logisticsServices}
              deliveries={deliveries}
              hourRates={hourRates}
              onCreateLogisticsService={handleCreateLogisticsService}
              onToggleServiceOnline={handleToggleLogisticsOnline}
              onDeleteService={handleDeleteLogisticsService}
              onUpdateDeliveryStatus={handleUpdateDeliveryStatus}
              onPayDelivery={handlePayDelivery}
              onConfirmDeliveryPayment={handleConfirmDeliveryPayment}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'time-accountability' && (
            <TimeAccountabilityView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              listings={listings}
              serviceLogs={serviceLogs}
              hourRates={hourRates}
              purchasedExchangeHours={purchasedExchangeHours}
              soldExchangeHours={soldExchangeHours}
              batchReceivedHours={batchReceivedHours}
              savedBatches={savedBatches}
              selectedSessionListing={selectedSessionListing}
              onToggleOnlineStatus={handleToggleUserOnline}
              onUpdateWeeklyAvailability={handleUpdateWeeklyAvailability}
              onLogAvailabilityBlock={handleLogAvailabilityBlock}
              onLogClientSession={handleLogClientSession}
              onOpenBatchModal={(batchId) =>
                setBatchModalConfig({
                  open: true,
                  selectedBatchId: batchId,
                })
              }
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'messages' && (
            <MessagesView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              listings={listings}
              messages={messages}
              prefillRecipient={prefillMessagePeer}
              onSendMessage={handleSendMessage}
              onToggleMuteUid={handleToggleMuteUid}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'governance' && (
            <GovernanceWitnessView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              exemptions={exemptions}
              reports={reports}
              pictureHistory={pictureHistory}
              wealthSuccessorPlan={wealthSuccessorPlan}
              prefillReportTarget={prefillReportTarget}
              onUpdateProfile={handleUpdateProfile}
              onSaveLivePhoto={handleSaveLivePhoto}
              onRequestVideoCall={handleRequestVideoCall}
              onSaveWealthSuccessors={handleSaveWealthSuccessors}
              onSubmitExemption={handleSubmitExemption}
              onSubmitWitnessStatement={handleSubmitWitnessStatement}
              onSubmitReport={handleSubmitReport}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeSection === 'admin' && (
            <AdminPanelView
              userProfile={userProfile}
              userEmail={firebaseUser?.email || null}
              isPrimaryAdmin={isPrimaryAdmin}
              currentDelegate={currentDelegate}
              hourRates={hourRates}
              successorConfig={successorConfig}
              delegates={delegates}
              ceoVotes={ceoVotes}
              members={mergedMembers}
              pictureHistory={pictureHistory}
              grants={grants}
              reports={reports}
              exemptions={exemptions}
              onSaveHourRates={handleSaveHourRates}
              onSaveDelegate={handleSaveDelegate}
              onVoteCeo={handleVoteCeo}
              onSaveSuccessor={handleSaveSuccessor}
              onVerifyMember={handleVerifyMember}
              onUpdateMemberStatus={handleUpdateMemberStatus}
              onIssueGrant={handleIssueGrant}
              onCancelGrant={handleCancelGrant}
              onResolveReport={handleResolveReport}
              onResolveExemption={handleResolveExemption}
              onSelectProfile={setProfileModalTarget}
            />
          )}

          {activeSection === 'api' && (
            <AlmodearApiView
              userProfile={userProfile}
              isSignedIn={Boolean(firebaseUser)}
              members={mergedMembers}
              apis={apis}
              operations={apiOperations}
              onCreateApi={handleCreateApi}
              onRecordOperation={handleRecordApiOperation}
              onSelectProfile={setProfileModalTarget}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}
          </Suspense>
        </main>
      </div>

      <UserPublicProfileModal
        target={profileModalTarget}
        onClose={() => setProfileModalTarget(null)}
        currentUserProfile={userProfile}
        members={mergedMembers}
        listings={listings}
        menuItems={menuItems}
        exchangeOffers={exchangeOffers}
        hourRates={hourRates}
        onMessageUser={(uid, name, almodearUid) => {
          setPrefillMessagePeer({ uid, almodearUid, name });
          setActiveSection('messages');
        }}
        onToggleMuteUid={handleToggleMuteUid}
        onOpenSellerMenu={(uid) => {
          setMenuFilterSellerUid(uid);
          setActiveSection('menu-orders');
        }}
        onActionListing={(listing) => {
          setSelectedSessionListing(listing);
          setActiveSection('time-accountability');
        }}
        onOpenExchange={() => setActiveSection('exchange')}
        onReportUser={(reportTarget) => {
          setPrefillReportTarget(reportTarget);
          setActiveSection('governance');
        }}
      />

      {batchModalConfig.open && (
        <Suspense fallback={null}>
          <BatchPaymentModal
            open={batchModalConfig.open}
            onClose={() => setBatchModalConfig({ open: false })}
            userProfile={userProfile}
            members={mergedMembers}
            savedBatches={savedBatches}
            remainingBudgetHours={
              userProfile
                ? Math.max(
                    0,
                    userProfile.earnedHours +
                      userProfile.retirementBonusHours +
                      purchasedExchangeHours +
                      batchReceivedHours -
                      userProfile.deductedHours -
                      soldExchangeHours -
                      userProfile.receivedHours
                  )
                : 0
            }
            initialTitle={batchModalConfig.title}
            initialTotalHours={batchModalConfig.totalHours}
            initialAssociationId={batchModalConfig.associationId}
            initialRecipients={batchModalConfig.recipients}
            initialSelectedBatchId={batchModalConfig.selectedBatchId}
            onSaveBatch={handleSaveBatch}
            onExecuteBatch={handleExecuteBatch}
            onDeleteBatch={handleDeleteBatch}
            onSelectProfile={setProfileModalTarget}
          />
        </Suspense>
      )}
    </div>
  );
}
