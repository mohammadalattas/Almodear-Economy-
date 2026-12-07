import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  UserPlus,
  Check,
  X,
  Vote,
  MapPin,
  Layers,
  FolderKanban,
  FileText,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Send,
  BarChart3,
  ExternalLink,
  LogOut,
  Coins,
  CheckCircle2,
  Trash2,
  Link2,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Association,
  AssociationChatMessage,
  AssociationFunction,
  AssociationGuide,
  AssociationGuideComment,
  AssociationGuideStep,
  AssociationGuideVote,
  AssociationMember,
  AssociationPollVote,
  AssociationProject,
  AssociationScope,
  BLUEPRINT_LIMITS,
  ListScope,
  MenuItem,
  MenuOrder,
  PaymentBatchRecipient,
  ProfileTarget,
  UserProfile,
} from '../types';
import { computeAssociationProfitSplit, isSafeHttpUrl } from '../data/catalog';
import { UserAvatarBadge } from './UserAvatarBadge';

interface AssociationsViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  associations: Association[];
  menuItems: MenuItem[];
  orders: MenuOrder[];
  onOpenProfitBatch: (params: {
    title: string;
    associationId: string;
    totalHours: number;
    recipients: PaymentBatchRecipient[];
  }) => void;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function AssociationsView({
  userProfile,
  isSignedIn,
  members,
  associations,
  menuItems,
  orders,
  onOpenProfitBatch,
  onSelectProfile,
  onRequireSignIn,
}: AssociationsViewProps) {
  const [selectedAssocId, setSelectedAssocId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'members' | 'scopes-profit' | 'projects' | 'chat'>('members');

  // Create Association Form
  const [createOpen, setCreateOpen] = useState(false);
  const [assocName, setAssocName] = useState('');
  const [assocCategory, setAssocCategory] = useState('Community Trade & Projects');
  const [assocDesc, setAssocDesc] = useState('');

  // Selected Association Subcollections (scoped real-time listeners)
  const [assocMembers, setAssocMembers] = useState<AssociationMember[]>([]);
  const [projects, setProjects] = useState<AssociationProject[]>([]);
  const [functionsList, setFunctionsList] = useState<AssociationFunction[]>([]);
  const [guides, setGuides] = useState<AssociationGuide[]>([]);
  const [guideVotes, setGuideVotes] = useState<AssociationGuideVote[]>([]);
  const [guideComments, setGuideComments] = useState<AssociationGuideComment[]>([]);
  const [chatMessages, setChatMessages] = useState<AssociationChatMessage[]>([]);
  const [pollVotes, setPollVotes] = useState<AssociationPollVote[]>([]);

  // Invite & Scope forms
  const [inviteUid, setInviteUid] = useState('');
  const [scopeTier, setScopeTier] = useState<ListScope>('district');
  const [scopeCountry, setScopeCountry] = useState(userProfile?.country || 'Saudi Arabia');
  const [scopeCity, setScopeCity] = useState(userProfile?.city || 'Riyadh');
  const [scopeDistrict, setScopeDistrict] = useState(userProfile?.district || 'Al Olaya');
  const [scopeLeaderUid, setScopeLeaderUid] = useState('');
  const [bonusProfitInput, setBonusProfitInput] = useState(0);

  // Project -> Function -> Guide selection & builders
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedFunctionId, setSelectedFunctionId] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [functionTitle, setFunctionTitle] = useState('');
  const [functionDesc, setFunctionDesc] = useState('');

  // Guide builder
  const [guideTitle, setGuideTitle] = useState('');
  const [guideSummary, setGuideSummary] = useState('');
  const [stepsDraft, setStepsDraft] = useState<AssociationGuideStep[]>([
    {
      id: 'step_1',
      text: '',
      imageUrl: '',
      videoUrl: '',
      documentUrl: '',
      linkUrl: '',
      estimatedCost: 0,
      shoppingLinks: '',
    },
  ]);

  // Guide Commenting & Execution UI state
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [replyTargets, setReplyTargets] = useState<Record<string, string | null>>({});
  const [assignDrafts, setAssignDrafts] = useState<Record<string, string[]>>({});
  const [execReportDrafts, setExecReportDrafts] = useState<Record<string, string>>({});

  // Scope Open Chat & Polls state
  const [chatTargetScopeId, setChatTargetScopeId] = useState('all');
  const [chatMsgType, setChatMsgType] = useState<'text' | 'link' | 'image' | 'video' | 'document' | 'poll'>('text');
  const [chatBody, setChatBody] = useState('');
  const [chatMediaUrl, setChatMediaUrl] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('Approve Plan\nRevise Scope\nDefer to Next Week');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Auto-select first association
  useEffect(() => {
    if (!selectedAssocId && associations.length > 0) {
      setSelectedAssocId(associations[0].id);
    }
  }, [associations, selectedAssocId]);

  const selectedAssoc = useMemo(
    () => associations.find((a) => a.id === selectedAssocId) || null,
    [associations, selectedAssocId]
  );

  useEffect(() => {
    if (selectedAssoc) {
      setBonusProfitInput(selectedAssoc.bonusProfitHours ?? 0);
    }
  }, [selectedAssoc]);

  // Scoped subcollection subscriptions for selectedAssocId
  useEffect(() => {
    if (!isSignedIn || !selectedAssocId) {
      setAssocMembers([]);
      setProjects([]);
      setFunctionsList([]);
      setGuides([]);
      setGuideVotes([]);
      setGuideComments([]);
      setChatMessages([]);
      setPollVotes([]);
      return;
    }

    const unsubMembers = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'members'), where('associationId', '==', selectedAssocId), limit(60)),
      (snap) => setAssocMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationMember, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/members`)
    );

    const unsubProjects = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'projects'), where('associationId', '==', selectedAssocId), limit(40)),
      (snap) => setProjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationProject, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/projects`)
    );

    const unsubFunctions = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'functions'), where('associationId', '==', selectedAssocId), limit(60)),
      (snap) => setFunctionsList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationFunction, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/functions`)
    );

    const unsubGuides = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'guides'), where('associationId', '==', selectedAssocId), limit(80)),
      (snap) => setGuides(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationGuide, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/guides`)
    );

    const unsubGuideVotes = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'guide_votes'), where('associationId', '==', selectedAssocId), limit(150)),
      (snap) => setGuideVotes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationGuideVote, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/guide_votes`)
    );

    const unsubComments = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'guide_comments'), where('associationId', '==', selectedAssocId), limit(150)),
      (snap) => setGuideComments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationGuideComment, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/guide_comments`)
    );

    const unsubChat = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'chat_messages'), where('associationId', '==', selectedAssocId), limit(100)),
      (snap) => setChatMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationChatMessage, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/chat_messages`)
    );

    const unsubPollVotes = onSnapshot(
      query(collection(db, 'associations', selectedAssocId, 'poll_votes'), where('associationId', '==', selectedAssocId), limit(150)),
      (snap) => setPollVotes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssociationPollVote, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `associations/${selectedAssocId}/poll_votes`)
    );

    return () => {
      unsubMembers();
      unsubProjects();
      unsubFunctions();
      unsubGuides();
      unsubGuideVotes();
      unsubComments();
      unsubChat();
      unsubPollVotes();
    };
  }, [isSignedIn, selectedAssocId]);

  const myMembership = useMemo(
    () => (userProfile ? assocMembers.find((m) => m.uid === userProfile.uid) || null : null),
    [assocMembers, userProfile]
  );

  const isLeader = Boolean(selectedAssoc && userProfile && selectedAssoc.leaderUid === userProfile.uid);
  const isActiveAssociate = Boolean(myMembership?.status === 'active' || isLeader);
  const activeAssociates = useMemo(
    () => assocMembers.filter((m) => m.status === 'active'),
    [assocMembers]
  );
  const pendingRequests = useMemo(
    () => assocMembers.filter((m) => m.status === 'requested'),
    [assocMembers]
  );

  // Leader vote tallies across active associates
  const leaderVoteTallies = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of activeAssociates) {
      if (m.votedLeaderUid) {
        counts[m.votedLeaderUid] = (counts[m.votedLeaderUid] || 0) + 1;
      }
    }
    return counts;
  }, [activeAssociates]);

  // Filter eligible scope leaders by users' current country, city, and district
  const filteredScopeLeaderCandidates = useMemo(() => {
    const norm = (s?: string) => (s || '').trim().toLowerCase();
    const tCo = norm(scopeCountry);
    const tCi = norm(scopeCity);
    const tDi = norm(scopeDistrict);

    return activeAssociates.filter((a) => {
      const profile = members.find((m) => m.uid === a.uid);
      const uCo = norm(profile?.country ?? a.country);
      const uCi = norm(profile?.city ?? a.city);
      const uDi = norm(profile?.district ?? a.district);

      if (scopeTier === 'global') return true;
      if (scopeTier === 'country') return !tCo || uCo === tCo;
      if (scopeTier === 'city') return (!tCo || uCo === tCo) && (!tCi || uCi === tCi);
      return (!tCo || uCo === tCo) && (!tCi || uCi === tCi) && (!tDi || uDi === tDi);
    });
  }, [activeAssociates, members, scopeTier, scopeCountry, scopeCity, scopeDistrict]);

  // Linked item profit computation
  const linkedOrderProfitHours = useMemo(() => {
    if (!selectedAssoc || selectedAssoc.linkedItemIds.length === 0) return 0;
    const setIds = new Set(selectedAssoc.linkedItemIds);
    return Number(
      orders
        .filter((o) => setIds.has(o.itemId) && o.status !== 'disputed')
        .reduce((sum, o) => sum + (o.totalHours || 0), 0)
        .toFixed(2)
    );
  }, [selectedAssoc, orders]);

  const totalAssociationProfitHours = useMemo(
    () => Number((linkedOrderProfitHours + (selectedAssoc?.bonusProfitHours ?? 0)).toFixed(2)),
    [linkedOrderProfitHours, selectedAssoc?.bonusProfitHours]
  );

  const profitSplitRecipients = useMemo(() => {
    if (!selectedAssoc) return [];
    return computeAssociationProfitSplit(
      activeAssociates,
      selectedAssoc.scopes || [],
      selectedAssoc.leaderUid,
      totalAssociationProfitHours
    );
  }, [selectedAssoc, activeAssociates, totalAssociationProfitHours]);

  // Keep project/function selection valid
  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const projectFunctions = useMemo(
    () => functionsList.filter((f) => f.projectId === selectedProjectId),
    [functionsList, selectedProjectId]
  );

  useEffect(() => {
    if (projectFunctions.length > 0 && !projectFunctions.some((f) => f.id === selectedFunctionId)) {
      setSelectedFunctionId(projectFunctions[0].id);
    } else if (projectFunctions.length === 0) {
      setSelectedFunctionId('');
    }
  }, [projectFunctions, selectedFunctionId]);

  const functionGuides = useMemo(
    () => guides.filter((g) => g.functionId === selectedFunctionId),
    [guides, selectedFunctionId]
  );

  const totalGuideStepsCost = useMemo(
    () => Number(stepsDraft.reduce((s, st) => s + (Number(st.estimatedCost) || 0), 0).toFixed(2)),
    [stepsDraft]
  );

  // Scopes the current user is allowed to post/read cleanly
  const myLedScopes = useMemo(() => {
    if (!selectedAssoc || !userProfile) return [];
    return (selectedAssoc.scopes || []).filter((s) => s.leaderUid === userProfile.uid);
  }, [selectedAssoc, userProfile]);

  const visibleChatMessages = useMemo(() => {
    return chatMessages.filter((m) =>
      chatTargetScopeId === 'all' ? m.targetScopeId === 'all' : m.targetScopeId === chatTargetScopeId
    );
  }, [chatMessages, chatTargetScopeId]);

  // Handlers
  const handleCreateAssociation = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (assocName.trim().length < 2) return;
    setBusy(true);
    setFeedback(null);
    try {
      const assocRef = await addDoc(collection(db, 'associations'), {
        name: assocName.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        description: assocDesc.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        category: assocCategory.trim().slice(0, BLUEPRINT_LIMITS.CATEGORY_MAX),
        creatorUid: userProfile.uid,
        creatorAlmodearUid: userProfile.almodearUid,
        creatorName: userProfile.displayName,
        leaderUid: userProfile.uid,
        leaderAlmodearUid: userProfile.almodearUid,
        leaderName: userProfile.displayName,
        linkedItemIds: [],
        linkedItemNumbers: [],
        bonusProfitHours: 0,
        scopes: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'associations', assocRef.id, 'members', userProfile.uid), {
        associationId: assocRef.id,
        uid: userProfile.uid,
        almodearUid: userProfile.almodearUid,
        displayName: userProfile.displayName,
        nationality: userProfile.nationality || '',
        country: userProfile.country || '',
        city: userProfile.city || '',
        district: userProfile.district || '',
        role: 'leader',
        status: 'active',
        votedLeaderUid: userProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setSelectedAssocId(assocRef.id);
      setAssocName('');
      setAssocDesc('');
      setCreateOpen(false);
      setFeedback(`Created association "${assocName.trim()}" and enrolled you as founding leader.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'associations');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestJoin = async () => {
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (!selectedAssoc) return;
    setBusy(true);
    try {
      const mRef = doc(db, 'associations', selectedAssoc.id, 'members', userProfile.uid);
      if (myMembership) {
        await updateDoc(mRef, {
          status: myMembership.status === 'invited' ? 'active' : 'requested',
          nationality: userProfile.nationality || '',
          country: userProfile.country || '',
          city: userProfile.city || '',
          district: userProfile.district || '',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(mRef, {
          associationId: selectedAssoc.id,
          uid: userProfile.uid,
          almodearUid: userProfile.almodearUid,
          displayName: userProfile.displayName,
          nationality: userProfile.nationality || '',
          country: userProfile.country || '',
          city: userProfile.city || '',
          district: userProfile.district || '',
          role: 'member',
          status: 'requested',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback(
        myMembership?.status === 'invited'
          ? `Accepted invitation to join ${selectedAssoc.name}.`
          : `Join request sent to ${selectedAssoc.leaderName}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `associations/${selectedAssoc.id}/members`);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveAssociation = async () => {
    if (!userProfile || !selectedAssoc || !myMembership) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'members', userProfile.uid), {
        status: 'left',
        updatedAt: serverTimestamp(),
      });
      setFeedback(`You have left ${selectedAssoc.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}/members`);
    } finally {
      setBusy(false);
    }
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!isLeader || !selectedAssoc || !inviteUid) return;
    const target = members.find((m) => m.uid === inviteUid);
    if (!target) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'associations', selectedAssoc.id, 'members', target.uid), {
        associationId: selectedAssoc.id,
        uid: target.uid,
        almodearUid: target.almodearUid,
        displayName: target.displayName,
        nationality: target.nationality || '',
        country: target.country || '',
        city: target.city || '',
        district: target.district || '',
        role: 'member',
        status: 'invited',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInviteUid('');
      setFeedback(`Invited ${target.displayName} (${target.almodearUid}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `associations/${selectedAssoc.id}/members`);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveMember = async (member: AssociationMember, approve: boolean) => {
    if (!isLeader || !selectedAssoc) return;
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'members', member.uid), {
        status: approve ? 'active' : 'left',
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        approve
          ? `Approved ${member.displayName} as an active associate.`
          : `Declined ${member.displayName}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}/members`);
    }
  };

  // Single changeable vote per associate for Association Leader
  const handleVoteLeader = async (candidate: AssociationMember) => {
    if (!userProfile || !selectedAssoc || !isActiveAssociate) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'members', userProfile.uid), {
        votedLeaderUid: candidate.uid,
        updatedAt: serverTimestamp(),
      });

      // Recompute tally locally with this vote applied and elect top candidate if strict leader
      const nextVotes: Record<string, number> = {};
      for (const m of activeAssociates) {
        const vUid = m.uid === userProfile.uid ? candidate.uid : m.votedLeaderUid;
        if (vUid) {
          nextVotes[vUid] = (nextVotes[vUid] || 0) + 1;
        }
      }
      const sorted = Object.entries(nextVotes).sort((a, b) => b[1] - a[1]);
      if (sorted.length > 0) {
        const [topUid, topCount] = sorted[0];
        const currentCount = nextVotes[selectedAssoc.leaderUid] || 0;
        if (topUid !== selectedAssoc.leaderUid && topCount > currentCount) {
          const winner = activeAssociates.find((m) => m.uid === topUid);
          if (winner) {
            await updateDoc(doc(db, 'associations', selectedAssoc.id), {
              leaderUid: winner.uid,
              leaderAlmodearUid: winner.almodearUid,
              leaderName: winner.displayName,
              updatedAt: serverTimestamp(),
            });
            setFeedback(
              `Vote recorded. ${winner.displayName} now leads the election (${topCount} votes) and is elected Association Leader!`
            );
            return;
          }
        }
      }
      setFeedback(`Your changeable leader vote is now set to ${candidate.displayName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}/members`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddScope = async (e: FormEvent) => {
    e.preventDefault();
    if (!isLeader || !selectedAssoc) return;
    const chosenLeader =
      filteredScopeLeaderCandidates.find((c) => c.uid === scopeLeaderUid) ||
      filteredScopeLeaderCandidates[0] ||
      activeAssociates[0];
    if (!chosenLeader) return;

    const newScope: AssociationScope = {
      id: `scope_${Date.now()}`,
      scope: scopeTier,
      country: scopeCountry.trim(),
      city: scopeCity.trim(),
      district: scopeDistrict.trim(),
      leaderUid: chosenLeader.uid,
      leaderAlmodearUid: chosenLeader.almodearUid,
      leaderName: chosenLeader.displayName,
    };

    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id), {
        scopes: [...(selectedAssoc.scopes || []), newScope].slice(0, 15),
        updatedAt: serverTimestamp(),
      });
      if (chosenLeader.role !== 'leader') {
        await updateDoc(doc(db, 'associations', selectedAssoc.id, 'members', chosenLeader.uid), {
          role: 'scope_leader',
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback(
        `Added ${scopeTier} scope with ${chosenLeader.displayName} as Scope Leader (2x profit share).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}`);
    }
  };

  const handleRemoveScope = async (scopeId: string) => {
    if (!isLeader || !selectedAssoc) return;
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id), {
        scopes: (selectedAssoc.scopes || []).filter((s) => s.id !== scopeId),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}`);
    }
  };

  const handleToggleLinkedItem = async (item: MenuItem) => {
    if (!isLeader || !selectedAssoc) return;
    const exists = selectedAssoc.linkedItemIds.includes(item.id);
    const nextIds = exists
      ? selectedAssoc.linkedItemIds.filter((id) => id !== item.id)
      : [...selectedAssoc.linkedItemIds, item.id].slice(0, 20);
    const nextNums = exists
      ? selectedAssoc.linkedItemNumbers.filter((n) => n !== item.itemNumber)
      : [...selectedAssoc.linkedItemNumbers, item.itemNumber].slice(0, 20);
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id), {
        linkedItemIds: nextIds,
        linkedItemNumbers: nextNums,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}`);
    }
  };

  const handleSaveBonusProfit = async () => {
    if (!isLeader || !selectedAssoc) return;
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id), {
        bonusProfitHours: Math.max(0, Number(bonusProfitInput) || 0),
        updatedAt: serverTimestamp(),
      });
      setFeedback('Updated additional profit hours received by leader.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}`);
    }
  };

  // Project / Function / Guide CRUD
  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!userProfile || !selectedAssoc || !isActiveAssociate) return;
    if (projectTitle.trim().length < 2) return;
    try {
      const ref = await addDoc(collection(db, 'associations', selectedAssoc.id, 'projects'), {
        associationId: selectedAssoc.id,
        title: projectTitle.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        description: projectDesc.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        createdByUid: userProfile.uid,
        createdByName: userProfile.displayName,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedProjectId(ref.id);
      setProjectTitle('');
      setProjectDesc('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `associations/${selectedAssoc.id}/projects`);
    }
  };

  const handleCreateFunction = async (e: FormEvent) => {
    e.preventDefault();
    if (!userProfile || !selectedAssoc || !selectedProjectId || !isActiveAssociate) return;
    if (functionTitle.trim().length < 2) return;
    try {
      const ref = await addDoc(collection(db, 'associations', selectedAssoc.id, 'functions'), {
        associationId: selectedAssoc.id,
        projectId: selectedProjectId,
        title: functionTitle.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        description: functionDesc.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        createdByUid: userProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedFunctionId(ref.id);
      setFunctionTitle('');
      setFunctionDesc('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `associations/${selectedAssoc.id}/functions`);
    }
  };

  const handleCreateGuide = async (e: FormEvent) => {
    e.preventDefault();
    if (!userProfile || !selectedAssoc || !selectedProjectId || !selectedFunctionId || !isActiveAssociate) {
      return;
    }
    if (guideTitle.trim().length < 2) return;

    const cleanSteps: AssociationGuideStep[] = stepsDraft
      .filter((st) => st.text.trim().length > 0)
      .slice(0, 25)
      .map((st, idx) => ({
        id: st.id || `step_${idx + 1}`,
        text: st.text.trim(),
        ...(isSafeHttpUrl(st.imageUrl) ? { imageUrl: st.imageUrl!.trim() } : {}),
        ...(isSafeHttpUrl(st.videoUrl) ? { videoUrl: st.videoUrl!.trim() } : {}),
        ...(isSafeHttpUrl(st.documentUrl) ? { documentUrl: st.documentUrl!.trim() } : {}),
        ...(isSafeHttpUrl(st.linkUrl) ? { linkUrl: st.linkUrl!.trim() } : {}),
        estimatedCost: Math.max(0, Number(st.estimatedCost) || 0),
        ...(st.shoppingLinks?.trim() ? { shoppingLinks: st.shoppingLinks.trim() } : {}),
      }));

    const totalCost = Number(
      cleanSteps.reduce((sum, st) => sum + st.estimatedCost, 0).toFixed(2)
    );

    try {
      await addDoc(collection(db, 'associations', selectedAssoc.id, 'guides'), {
        associationId: selectedAssoc.id,
        projectId: selectedProjectId,
        functionId: selectedFunctionId,
        title: guideTitle.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        summary: guideSummary.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        authorUid: userProfile.uid,
        authorAlmodearUid: userProfile.almodearUid,
        authorName: userProfile.displayName,
        steps: cleanSteps,
        totalEstimatedCost: totalCost,
        approvalStatus: 'pending',
        assignedUids: [],
        assignedNames: [],
        executionStatus: 'not_started',
        likesCount: 0,
        dislikesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setGuideTitle('');
      setGuideSummary('');
      setStepsDraft([
        {
          id: 'step_1',
          text: '',
          imageUrl: '',
          videoUrl: '',
          documentUrl: '',
          linkUrl: '',
          estimatedCost: 0,
          shoppingLinks: '',
        },
      ]);
      setFeedback('Published step-by-step guide for associate voting & leader review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `associations/${selectedAssoc.id}/guides`);
    }
  };

  const handleVoteGuide = async (guide: AssociationGuide, vote: 'like' | 'dislike') => {
    if (!userProfile || !selectedAssoc || !isActiveAssociate) return;
    const voteDocId = `${guide.id}_${userProfile.uid}`;
    try {
      await setDoc(doc(db, 'associations', selectedAssoc.id, 'guide_votes', voteDocId), {
        associationId: selectedAssoc.id,
        guideId: guide.id,
        voterUid: userProfile.uid,
        vote,
        updatedAt: serverTimestamp(),
      });

      const others = guideVotes.filter((v) => v.guideId === guide.id && v.voterUid !== userProfile.uid);
      const nextLikes = others.filter((v) => v.vote === 'like').length + (vote === 'like' ? 1 : 0);
      const nextDislikes = others.filter((v) => v.vote === 'dislike').length + (vote === 'dislike' ? 1 : 0);

      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'guides', guide.id), {
        likesCount: nextLikes,
        dislikesCount: nextDislikes,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `associations/${selectedAssoc.id}/guide_votes`);
    }
  };

  const handleAddGuideComment = async (guideId: string) => {
    if (!userProfile || !selectedAssoc || !isActiveAssociate) return;
    const body = (commentInputs[guideId] || '').trim();
    if (!body) return;
    try {
      const parentId = replyTargets[guideId];
      await addDoc(collection(db, 'associations', selectedAssoc.id, 'guide_comments'), {
        associationId: selectedAssoc.id,
        guideId,
        ...(parentId ? { parentCommentId: parentId } : {}),
        authorUid: userProfile.uid,
        authorAlmodearUid: userProfile.almodearUid,
        authorName: userProfile.displayName,
        body: body.slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        createdAt: serverTimestamp(),
      });
      setCommentInputs((p) => ({ ...p, [guideId]: '' }));
      setReplyTargets((p) => ({ ...p, [guideId]: null }));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `associations/${selectedAssoc.id}/guide_comments`);
    }
  };

  const handleLeaderApproveGuide = async (
    guide: AssociationGuide,
    approvalStatus: 'approved' | 'rejected'
  ) => {
    if (!isLeader || !selectedAssoc) return;
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'guides', guide.id), {
        approvalStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}/guides/${guide.id}`);
    }
  };

  const handleLeaderAssignExecutors = async (guide: AssociationGuide, assignedUids: string[]) => {
    if (!isLeader || !selectedAssoc) return;
    const names = assignedUids.map(
      (id) => activeAssociates.find((m) => m.uid === id)?.displayName || id
    );
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'guides', guide.id), {
        assignedUids,
        assignedNames: names,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Updated execution team for "${guide.title}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}/guides/${guide.id}`);
    }
  };

  const handleUpdateGuideExecution = async (
    guide: AssociationGuide,
    nextStatus: 'in_progress' | 'submitted_complete' | 'confirmed_complete'
  ) => {
    if (!userProfile || !selectedAssoc) return;
    const report = (execReportDrafts[guide.id] ?? guide.executionReport ?? '').trim().slice(0, 500);
    try {
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'guides', guide.id), {
        executionStatus: nextStatus,
        ...(report ? { executionReport: report } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `associations/${selectedAssoc.id}/guides/${guide.id}`);
    }
  };

  // Scope Open Chat + Polls
  const handleSendScopeChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!userProfile || !selectedAssoc || !isActiveAssociate) return;

    if (chatMsgType === 'poll') {
      const opts = pollOptionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((label, idx) => ({ id: `opt_${idx + 1}`, label, voteCount: 0 }));
      if (!pollQuestion.trim() || opts.length < 2) return;

      try {
        await addDoc(collection(db, 'associations', selectedAssoc.id, 'chat_messages'), {
          associationId: selectedAssoc.id,
          targetScopeId: chatTargetScopeId,
          senderUid: userProfile.uid,
          senderAlmodearUid: userProfile.almodearUid,
          senderName: userProfile.displayName,
          body: pollQuestion.trim(),
          messageType: 'poll',
          pollQuestion: pollQuestion.trim().slice(0, 200),
          pollOptions: opts,
          createdAt: serverTimestamp(),
        });
        setPollQuestion('');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `associations/${selectedAssoc.id}/chat_messages`);
      }
      return;
    }

    const cleanBody = chatBody.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX);
    const cleanUrl = isSafeHttpUrl(chatMediaUrl) ? chatMediaUrl.trim().slice(0, 300) : '';
    if (!cleanBody && !cleanUrl) return;

    try {
      await addDoc(collection(db, 'associations', selectedAssoc.id, 'chat_messages'), {
        associationId: selectedAssoc.id,
        targetScopeId: chatTargetScopeId,
        senderUid: userProfile.uid,
        senderAlmodearUid: userProfile.almodearUid,
        senderName: userProfile.displayName,
        body: cleanBody || chatMsgType.toUpperCase(),
        messageType: chatMsgType,
        ...(cleanUrl ? { mediaUrl: cleanUrl } : {}),
        createdAt: serverTimestamp(),
      });
      setChatBody('');
      setChatMediaUrl('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `associations/${selectedAssoc.id}/chat_messages`);
    }
  };

  const handleVotePoll = async (msg: AssociationChatMessage, optionId: string) => {
    if (!userProfile || !selectedAssoc || !isActiveAssociate || !msg.pollOptions) return;
    const voteId = `${msg.id}_${userProfile.uid}`;
    try {
      await setDoc(doc(db, 'associations', selectedAssoc.id, 'poll_votes', voteId), {
        associationId: selectedAssoc.id,
        messageId: msg.id,
        voterUid: userProfile.uid,
        optionId,
        updatedAt: serverTimestamp(),
      });

      const otherVotes = pollVotes.filter(
        (v) => v.messageId === msg.id && v.voterUid !== userProfile.uid
      );
      const nextOptions = msg.pollOptions.map((opt) => ({
        ...opt,
        voteCount:
          otherVotes.filter((v) => v.optionId === opt.id).length + (opt.id === optionId ? 1 : 0),
      }));
      await updateDoc(doc(db, 'associations', selectedAssoc.id, 'chat_messages', msg.id), {
        pollOptions: nextOptions,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `associations/${selectedAssoc.id}/poll_votes`);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24 md:pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Associations & Project Management</h1>
          <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
            Form associations, elect leaders (1 changeable vote), assign area scope leaders (2x profit split), manage Project → Function → Step-by-Step Guides, and run scope chats with polls.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isSignedIn) {
              onRequireSignIn();
              return;
            }
            setCreateOpen((v) => !v);
          }}
          className="gold-accent-btn px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Create Association</span>
        </button>
      </div>

      {feedback && (
        <div className="gold-container rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 text-[#166534]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {createOpen && (
        <form onSubmit={handleCreateAssociation} className="gold-container rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold">Launch New Almodear Association</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Association Name</label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                value={assocName}
                onChange={(e) => setAssocName(e.target.value)}
                placeholder="e.g. Riyadh Solar Installers Guild"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Category</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.CATEGORY_MAX}
                value={assocCategory}
                onChange={(e) => setAssocCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Mission & Charter</label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              value={assocDesc}
              onChange={(e) => setAssocDesc(e.target.value)}
              placeholder="Purpose, standards, and shared item production..."
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="gold-accent-btn px-4 py-2 rounded-lg font-semibold cursor-pointer">
              Create Association
            </button>
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}

      {!isSignedIn ? (
        <div className="gold-container rounded-xl p-6 text-sm flex flex-wrap items-center justify-between gap-4">
          <span>Sign in to create associations, join teams, elect leaders, and collaborate on projects.</span>
          <button type="button" onClick={onRequireSignIn} className="gold-accent-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer">
            Sign In
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Association Directory Sidebar */}
          <aside className="gold-container rounded-xl p-4 space-y-3 text-xs self-start">
            <div className="flex items-center gap-2 font-semibold">
              <Building2 className="w-4 h-4 text-[#8a681c]" />
              <span>Associations ({associations.length})</span>
            </div>

            {associations.length === 0 ? (
              <p className="text-[#5a4e36]">No associations yet. Click Create Association to start the first guild.</p>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-y-auto">
                {associations.map((a) => {
                  const selected = a.id === selectedAssocId;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAssocId(a.id)}
                      className={`w-full text-left rounded-lg p-3 border transition-colors cursor-pointer space-y-1 ${
                        selected ? 'bg-[#efe7cf] border-[#b4892c]' : 'bg-white border-[#d8c38a]'
                      }`}
                    >
                      <div className="font-bold text-sm truncate">{a.name}</div>
                      <div className="text-[11px] text-[#5a4e36]">
                        Leader: <strong>{a.leaderName}</strong> ({a.leaderAlmodearUid})
                      </div>
                      <div className="text-[11px] text-[#6e5c31]">
                        {a.scopes.length} Scopes · {a.linkedItemIds.length} Linked Items
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Selected Association Workspace */}
          <div className="lg:col-span-3 space-y-5">
            {!selectedAssoc ? (
              <div className="gold-container-muted rounded-xl p-6 text-sm">
                Select or create an association to manage associates, leader elections, scopes, profit sharing, projects, and open chat.
              </div>
            ) : (
              <>
                {/* Association Header + Membership Actions */}
                <section className="gold-container rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] uppercase font-semibold text-[#8a681c]">
                        {selectedAssoc.category || 'Association'}
                      </div>
                      <h2 className="text-xl font-bold">{selectedAssoc.name}</h2>
                      {selectedAssoc.description && (
                        <p className="text-[#4b4231] mt-1">{selectedAssoc.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span>Elected Leader:</span>
                        <UserAvatarBadge
                          uid={selectedAssoc.leaderUid}
                          almodearUid={selectedAssoc.leaderAlmodearUid}
                          name={selectedAssoc.leaderName}
                          members={members}
                          onSelectProfile={onSelectProfile}
                          size="xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!myMembership || myMembership.status === 'left' || myMembership.status === 'invited' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRequestJoin()}
                          className="gold-accent-btn px-3.5 py-2 rounded-lg font-semibold cursor-pointer"
                        >
                          {myMembership?.status === 'invited' ? 'Accept Invitation' : 'Request to Join'}
                        </button>
                      ) : myMembership.status === 'requested' ? (
                        <span className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold">
                          Join Request Pending Approval
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleLeaveAssociation()}
                          className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] text-[#991b1b] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Leave Association</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Workspace Sub-Navigation Tabs */}
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#d8c38a]">
                    {([
                      { id: 'members', label: `Associates & Election (${activeAssociates.length})`, icon: Vote },
                      { id: 'scopes-profit', label: `Area Scopes & 2x Profit (${selectedAssoc.scopes.length})`, icon: Coins },
                      { id: 'projects', label: `Projects & Guides (${projects.length})`, icon: FolderKanban },
                      { id: 'chat', label: `Scope Chat & Polls (${chatMessages.length})`, icon: MessageSquare },
                    ] as const).map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`px-3 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            activeTab === tab.id ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* TAB 1: ASSOCIATES, INVITES, JOIN APPROVALS & CHANGEABLE LEADER ELECTION */}
                {activeTab === 'members' && (
                  <div className="space-y-4 text-xs">
                    {isLeader && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <form onSubmit={handleInviteMember} className="gold-container rounded-xl p-4 space-y-2.5">
                          <div className="flex items-center gap-2 font-semibold">
                            <UserPlus className="w-4 h-4 text-[#8a681c]" />
                            <span>Invite Member to Association</span>
                          </div>
                          <div className="flex gap-2">
                            <select
                              value={inviteUid}
                              onChange={(e) => setInviteUid(e.target.value)}
                              className="flex-1 px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                            >
                              <option value="">Select Member...</option>
                              {members
                                .filter((m) => !assocMembers.some((am) => am.uid === m.uid && am.status === 'active'))
                                .map((m) => (
                                  <option key={m.uid} value={m.uid}>
                                    {m.displayName} ({m.almodearUid}){m.nationality ? ` · ${m.nationality}` : ''}
                                  </option>
                                ))}
                            </select>
                            <button type="submit" disabled={!inviteUid || busy} className="gold-accent-btn px-3.5 py-2 rounded-lg font-semibold cursor-pointer">
                              Invite
                            </button>
                          </div>
                        </form>

                        <div className="gold-container rounded-xl p-4 space-y-2">
                          <div className="font-semibold">Pending Join Requests ({pendingRequests.length})</div>
                          {pendingRequests.length === 0 ? (
                            <p className="text-[#5a4e36]">No pending join requests right now.</p>
                          ) : (
                            pendingRequests.map((req) => (
                              <div key={req.id} className="bg-white rounded-lg p-2.5 border border-[#d8c38a] flex items-center justify-between gap-2">
                                <UserAvatarBadge
                                  uid={req.uid}
                                  almodearUid={req.almodearUid}
                                  name={req.displayName}
                                  members={members}
                                  onSelectProfile={onSelectProfile}
                                  size="xs"
                                  subtitle={[req.nationality, req.city, req.country].filter(Boolean).join(' · ')}
                                />
                                <div className="flex gap-1">
                                  <button type="button" onClick={() => void handleApproveMember(req, true)} className="gold-accent-btn px-2 py-1 rounded font-semibold cursor-pointer">
                                    Approve
                                  </button>
                                  <button type="button" onClick={() => void handleApproveMember(req, false)} className="px-2 py-1 rounded bg-white border border-[#d8c38a] cursor-pointer">
                                    Decline
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    <section className="gold-container rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold">Active Associates & Leader Election</h3>
                          <p className="text-[#5a4e36]">
                            Every active associate gets 1 changeable vote to elect the association leader.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {activeAssociates.map((m) => {
                          const votesCount = leaderVoteTallies[m.uid] || 0;
                          const isMyVote = myMembership?.votedLeaderUid === m.uid;
                          const isCurrentLeader = selectedAssoc.leaderUid === m.uid;
                          return (
                            <div key={m.id} className="bg-white rounded-xl p-3.5 border border-[#d8c38a] flex items-center justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <UserAvatarBadge
                                  uid={m.uid}
                                  almodearUid={m.almodearUid}
                                  name={m.displayName}
                                  members={members}
                                  onSelectProfile={onSelectProfile}
                                  size="sm"
                                  subtitle={`${isCurrentLeader ? 'Association Leader' : m.role.replace('_', ' ')}${m.nationality ? ` · ${m.nationality}` : ''}`}
                                />
                                <div className="text-[11px] text-[#5a4e36]">
                                  {[m.district, m.city, m.country].filter(Boolean).join(', ')} ·{' '}
                                  <strong className="font-mono-tabular">{votesCount} votes</strong>
                                </div>
                              </div>

                              {isActiveAssociate && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleVoteLeader(m)}
                                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer shrink-0 ${
                                    isMyVote ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                                  }`}
                                >
                                  {isMyVote ? 'Voted Leader' : 'Vote Leader'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 2: AREA SCOPES, SCOPE LEADERS & LINKED ITEM PROFIT SPLIT (2X LEADERS -> SAVED BATCH DIALOG) */}
                {activeTab === 'scopes-profit' && (
                  <div className="space-y-4 text-xs">
                    {isLeader && (
                      <form onSubmit={handleAddScope} className="gold-container rounded-xl p-4 space-y-3">
                        <div className="flex items-center gap-2 font-semibold">
                          <MapPin className="w-4 h-4 text-[#8a681c]" />
                          <span>Add Area Scope & Assign Scope Leader (Filtered by User Country / City / District)</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                          <select
                            value={scopeTier}
                            onChange={(e) => setScopeTier(e.target.value as ListScope)}
                            className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          >
                            <option value="district">District</option>
                            <option value="city">City</option>
                            <option value="country">Country</option>
                            <option value="global">Global</option>
                          </select>
                          <input
                            type="text"
                            value={scopeCountry}
                            onChange={(e) => setScopeCountry(e.target.value)}
                            placeholder="Country"
                            className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          />
                          <input
                            type="text"
                            value={scopeCity}
                            onChange={(e) => setScopeCity(e.target.value)}
                            placeholder="City"
                            className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          />
                          <input
                            type="text"
                            value={scopeDistrict}
                            onChange={(e) => setScopeDistrict(e.target.value)}
                            placeholder="District"
                            className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          />
                          <select
                            value={scopeLeaderUid}
                            onChange={(e) => setScopeLeaderUid(e.target.value)}
                            className="px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          >
                            <option value="">
                              {filteredScopeLeaderCandidates.length > 0
                                ? `Scope Leader (${filteredScopeLeaderCandidates.length} in area)`
                                : 'No exact geo match (pick active)'}
                            </option>
                            {(filteredScopeLeaderCandidates.length > 0
                              ? filteredScopeLeaderCandidates
                              : activeAssociates
                            ).map((c) => (
                              <option key={c.uid} value={c.uid}>
                                {c.displayName} ({c.district || c.city || c.country || 'Member'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <button type="submit" className="gold-accent-btn px-4 py-2 rounded-lg font-semibold cursor-pointer">
                          Add Area Scope & Scope Leader
                        </button>
                      </form>
                    )}

                    {/* Active Scopes List */}
                    <section className="gold-container rounded-xl p-4 space-y-2.5">
                      <h3 className="text-base font-semibold">Defined Area Scopes ({selectedAssoc.scopes.length})</h3>
                      {selectedAssoc.scopes.length === 0 ? (
                        <p className="text-[#5a4e36]">No area scopes added yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {selectedAssoc.scopes.map((sc) => (
                            <div key={sc.id} className="bg-white rounded-lg p-3 border border-[#d8c38a] flex items-center justify-between gap-2">
                              <div>
                                <div className="uppercase font-bold text-[#8a681c]">
                                  {sc.scope} · {[sc.district, sc.city, sc.country].filter(Boolean).join(', ') || 'Global'}
                                </div>
                                <div className="text-[#5a4e36]">
                                  Scope Leader: <strong>{sc.leaderName}</strong> ({sc.leaderAlmodearUid}) · <strong>2x Double Share</strong>
                                </div>
                              </div>
                              {isLeader && (
                                <button type="button" onClick={() => void handleRemoveScope(sc.id)} className="p-1 text-[#991b1b] cursor-pointer">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Linked Listed Items & Profit Share -> Batch Payment Dialog */}
                    <section className="gold-container rounded-xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold">Project-Linked Listed Items & 2x Leader Profit Distribution</h3>
                          <p className="text-[#5a4e36]">
                            Total profit received from linked items ({linkedOrderProfitHours}h) + leader bonus ({selectedAssoc.bonusProfitHours ?? 0}h) ={' '}
                            <strong className="font-mono-tabular">{totalAssociationProfitHours}h</strong>. Leaders (Association & Scope) receive double (2x) the percentage of regular associates.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={profitSplitRecipients.length === 0}
                          onClick={() =>
                            onOpenProfitBatch({
                              title: `${selectedAssoc.name} · Profit Share`,
                              associationId: selectedAssoc.id,
                              totalHours: totalAssociationProfitHours,
                              recipients: profitSplitRecipients,
                            })
                          }
                          className="gold-accent-btn px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Coins className="w-4 h-4" />
                          <span>Open Profit Split in Saved Batch Dialog</span>
                        </button>
                      </div>

                      {isLeader && (
                        <div className="bg-white rounded-xl border border-[#d8c38a] p-3.5 space-y-2.5">
                          <div className="font-semibold">Link Listed Menu Items to This Association</div>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                            {menuItems.map((item) => {
                              const linked = selectedAssoc.linkedItemIds.includes(item.id);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => void handleToggleLinkedItem(item)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                    linked ? 'gold-accent-btn' : 'bg-white border-[#d8c38a]'
                                  }`}
                                >
                                  {linked ? '✓ ' : '+ '}
                                  {item.itemNumber}: {item.title} ({item.priceHours}h)
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <label className="font-semibold">Additional Profit Received by Leader (Hours):</label>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={bonusProfitInput}
                              onChange={(e) => setBonusProfitInput(Number(e.target.value))}
                              className="w-24 px-2 py-1 rounded border border-[#d8c38a] font-mono-tabular"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveBonusProfit()}
                              className="px-3 py-1 rounded-lg bg-white border border-[#d8c38a] font-semibold cursor-pointer"
                            >
                              Save Profit Pool
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="bg-white rounded-xl border border-[#d8c38a] overflow-x-auto">
                        <table className="w-full text-left">
                          <thead className="border-b border-[#d8c38a] text-[11px] uppercase text-[#5a4e36]">
                            <tr>
                              <th className="px-3 py-2">Associate</th>
                              <th className="px-3 py-2">Role & Weight</th>
                              <th className="px-3 py-2 text-right">Share (%)</th>
                              <th className="px-3 py-2 text-right">Profit (Hours)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#efe7cf]">
                            {profitSplitRecipients.map((r) => (
                              <tr key={r.uid}>
                                <td className="px-3 py-2">
                                  <UserAvatarBadge
                                    uid={r.uid}
                                    almodearUid={r.almodearUid}
                                    name={r.name}
                                    members={members}
                                    onSelectProfile={onSelectProfile}
                                    size="xs"
                                  />
                                </td>
                                <td className="px-3 py-2 font-medium">{r.role}</td>
                                <td className="px-3 py-2 text-right font-mono-tabular font-semibold">{r.percent}%</td>
                                <td className="px-3 py-2 text-right font-mono-tabular font-bold">{r.hours}h</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 3: PROJECT -> FUNCTION -> STEP-BY-STEP GUIDE MANAGEMENT */}
                {activeTab === 'projects' && (
                  <div className="space-y-5 text-xs">
                    {/* Projects & Functions Row */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <section className="gold-container rounded-xl p-4 space-y-3">
                        <div className="flex items-center gap-2 font-semibold">
                          <FolderKanban className="w-4 h-4 text-[#8a681c]" />
                          <span>1. Projects ({projects.length})</span>
                        </div>
                        {isActiveAssociate && (
                          <form onSubmit={handleCreateProject} className="space-y-2">
                            <input
                              type="text"
                              required
                              value={projectTitle}
                              onChange={(e) => setProjectTitle(e.target.value)}
                              placeholder="New Project title..."
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                            />
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={projectDesc}
                                onChange={(e) => setProjectDesc(e.target.value)}
                                placeholder="Project goal..."
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
                              />
                              <button type="submit" className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer">
                                Add Project
                              </button>
                            </div>
                          </form>
                        )}
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {projects.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedProjectId(p.id)}
                              className={`w-full text-left p-2.5 rounded-lg border cursor-pointer ${
                                selectedProjectId === p.id ? 'bg-[#efe7cf] border-[#b4892c]' : 'bg-white border-[#d8c38a]'
                              }`}
                            >
                              <div className="font-bold">{p.title}</div>
                              {p.description && <div className="text-[11px] text-[#5a4e36]">{p.description}</div>}
                            </button>
                          ))}
                        </div>
                      </section>

                      <section className="gold-container rounded-xl p-4 space-y-3">
                        <div className="flex items-center gap-2 font-semibold">
                          <Layers className="w-4 h-4 text-[#8a681c]" />
                          <span>2. Functions under Selected Project ({projectFunctions.length})</span>
                        </div>
                        {isActiveAssociate && selectedProjectId && (
                          <form onSubmit={handleCreateFunction} className="space-y-2">
                            <input
                              type="text"
                              required
                              value={functionTitle}
                              onChange={(e) => setFunctionTitle(e.target.value)}
                              placeholder="New Function title (e.g. Solar Assembly)..."
                              className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#d8c38a]"
                            />
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={functionDesc}
                                onChange={(e) => setFunctionDesc(e.target.value)}
                                placeholder="Function role..."
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
                              />
                              <button type="submit" className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer">
                                Add Function
                              </button>
                            </div>
                          </form>
                        )}
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {projectFunctions.map((fn) => (
                            <button
                              key={fn.id}
                              type="button"
                              onClick={() => setSelectedFunctionId(fn.id)}
                              className={`w-full text-left p-2.5 rounded-lg border cursor-pointer ${
                                selectedFunctionId === fn.id ? 'bg-[#efe7cf] border-[#b4892c]' : 'bg-white border-[#d8c38a]'
                              }`}
                            >
                              <div className="font-bold">{fn.title}</div>
                              {fn.description && <div className="text-[11px] text-[#5a4e36]">{fn.description}</div>}
                            </button>
                          ))}
                        </div>
                      </section>
                    </div>

                    {/* 3. Create Step-by-Step Guide */}
                    {isActiveAssociate && selectedFunctionId && (
                      <form onSubmit={handleCreateGuide} className="gold-container rounded-xl p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 font-semibold">
                            <FileText className="w-4 h-4 text-[#8a681c]" />
                            <span>3. Create Step-by-Step Guide (Auto Total Cost: ${totalGuideStepsCost})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setStepsDraft((prev) =>
                                prev.length < 25
                                  ? [
                                      ...prev,
                                      {
                                        id: `step_${prev.length + 1}_${Date.now()}`,
                                        text: '',
                                        imageUrl: '',
                                        videoUrl: '',
                                        documentUrl: '',
                                        linkUrl: '',
                                        estimatedCost: 0,
                                        shoppingLinks: '',
                                      },
                                    ]
                                  : prev
                              )
                            }
                            className="px-3 py-1 rounded-lg bg-white border border-[#d8c38a] font-semibold cursor-pointer"
                          >
                            + Add Step
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={guideTitle}
                            onChange={(e) => setGuideTitle(e.target.value)}
                            placeholder="Guide Title..."
                            className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          />
                          <input
                            type="text"
                            value={guideSummary}
                            onChange={(e) => setGuideSummary(e.target.value)}
                            placeholder="Guide Summary..."
                            className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a]"
                          />
                        </div>

                        <div className="space-y-2.5">
                          {stepsDraft.map((st, idx) => (
                            <div key={st.id} className="bg-white rounded-xl p-3 border border-[#d8c38a] space-y-2">
                              <div className="flex items-center justify-between font-bold text-[#8a681c]">
                                <span>Step {idx + 1}</span>
                                {stepsDraft.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setStepsDraft((prev) => prev.filter((_, i) => i !== idx))}
                                    className="text-[#991b1b] cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <textarea
                                rows={2}
                                required
                                value={st.text}
                                onChange={(e) =>
                                  setStepsDraft((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item))
                                  )
                                }
                                placeholder="Step instructions..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#d8c38a]"
                              />
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                <input
                                  type="url"
                                  value={st.imageUrl || ''}
                                  onChange={(e) =>
                                    setStepsDraft((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, imageUrl: e.target.value } : item))
                                    )
                                  }
                                  placeholder="Optional Image URL (https://)"
                                  className="px-2 py-1.5 rounded border border-[#d8c38a]"
                                />
                                <input
                                  type="url"
                                  value={st.videoUrl || ''}
                                  onChange={(e) =>
                                    setStepsDraft((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, videoUrl: e.target.value } : item))
                                    )
                                  }
                                  placeholder="Optional Video URL (https://)"
                                  className="px-2 py-1.5 rounded border border-[#d8c38a]"
                                />
                                <input
                                  type="url"
                                  value={st.documentUrl || ''}
                                  onChange={(e) =>
                                    setStepsDraft((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, documentUrl: e.target.value } : item))
                                    )
                                  }
                                  placeholder="Optional Document URL (https://)"
                                  className="px-2 py-1.5 rounded border border-[#d8c38a]"
                                />
                                <input
                                  type="url"
                                  value={st.linkUrl || ''}
                                  onChange={(e) =>
                                    setStepsDraft((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, linkUrl: e.target.value } : item))
                                    )
                                  }
                                  placeholder="Optional Reference Link (https://)"
                                  className="px-2 py-1.5 rounded border border-[#d8c38a]"
                                />
                                <input
                                  type="text"
                                  value={st.shoppingLinks || ''}
                                  onChange={(e) =>
                                    setStepsDraft((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, shoppingLinks: e.target.value } : item
                                      )
                                    )
                                  }
                                  placeholder="Shopping link(s)..."
                                  className="px-2 py-1.5 rounded border border-[#d8c38a]"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={st.estimatedCost}
                                  onChange={(e) =>
                                    setStepsDraft((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, estimatedCost: Number(e.target.value) } : item
                                      )
                                    )
                                  }
                                  placeholder="Estimated Cost"
                                  className="px-2 py-1.5 rounded border border-[#d8c38a] font-mono-tabular font-semibold"
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <button type="submit" className="gold-accent-btn px-4 py-2 rounded-lg font-semibold cursor-pointer">
                          Publish Guide (Total Cost: {totalGuideStepsCost})
                        </button>
                      </form>
                    )}

                    {/* Function Guides List with Like/Dislike, Replies, Leader Approval & Assignment, Execution Reports */}
                    <section className="space-y-4">
                      {functionGuides.map((g) => {
                        const myVote = guideVotes.find((v) => v.guideId === g.id && v.voterUid === userProfile?.uid)?.vote;
                        const comments = guideComments.filter((c) => c.guideId === g.id);
                        const isAssigned = Boolean(userProfile && g.assignedUids.includes(userProfile.uid));
                        const selectedAssignUids = assignDrafts[g.id] ?? g.assignedUids;
                        return (
                          <article key={g.id} className="gold-container rounded-xl p-5 space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase">
                                  <span className="px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                                    Approval: {g.approvalStatus}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                                    Execution: {g.executionStatus.replace(/_/g, ' ')}
                                  </span>
                                  <span className="font-mono-tabular px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                                    Total Cost: {g.totalEstimatedCost}
                                  </span>
                                </div>
                                <h4 className="text-lg font-bold mt-1">{g.title}</h4>
                                {g.summary && <p className="text-[#4b4231]">{g.summary}</p>}
                                <div className="mt-1">
                                  <UserAvatarBadge
                                    uid={g.authorUid}
                                    almodearUid={g.authorAlmodearUid}
                                    name={g.authorName}
                                    members={members}
                                    onSelectProfile={onSelectProfile}
                                    size="xs"
                                    subtitle="Guide Author"
                                  />
                                </div>
                              </div>

                              {/* Like / Dislike & Leader Approve / Reject */}
                              <div className="flex flex-wrap items-center gap-2">
                                {isActiveAssociate && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleVoteGuide(g, 'like')}
                                      className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-semibold cursor-pointer ${
                                        myVote === 'like' ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                                      }`}
                                    >
                                      <ThumbsUp className="w-3.5 h-3.5" />
                                      <span>{g.likesCount}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleVoteGuide(g, 'dislike')}
                                      className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-semibold cursor-pointer ${
                                        myVote === 'dislike' ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                                      }`}
                                    >
                                      <ThumbsDown className="w-3.5 h-3.5" />
                                      <span>{g.dislikesCount}</span>
                                    </button>
                                  </>
                                )}
                                {isLeader && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleLeaderApproveGuide(g, 'approved')}
                                      className="gold-accent-btn px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Approve</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleLeaderApproveGuide(g, 'rejected')}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      <span>Reject</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Step-by-Step Details */}
                            <div className="space-y-2">
                              {g.steps.map((st, idx) => (
                                <div key={st.id} className="bg-white rounded-lg p-3 border border-[#d8c38a] space-y-1.5">
                                  <div className="flex items-center justify-between font-bold">
                                    <span>Step {idx + 1}</span>
                                    <span className="font-mono-tabular">Est. Cost: {st.estimatedCost}</span>
                                  </div>
                                  <p>{st.text}</p>
                                  <div className="flex flex-wrap gap-2 text-[11px]">
                                    {isSafeHttpUrl(st.linkUrl) && (
                                      <a href={st.linkUrl} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1 text-[#8a681c]">
                                        <Link2 className="w-3 h-3" /> Link <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                    {isSafeHttpUrl(st.documentUrl) && (
                                      <a href={st.documentUrl} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1 text-[#8a681c]">
                                        Document <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                    {st.shoppingLinks && (
                                      <span className="text-[#5a4e36]">Shopping: {st.shoppingLinks}</span>
                                    )}
                                  </div>
                                  {isSafeHttpUrl(st.imageUrl) && (
                                    <img src={st.imageUrl} alt={`Step ${idx + 1}`} referrerPolicy="no-referrer" className="w-40 h-24 object-cover rounded border border-[#d8c38a]" />
                                  )}
                                  {isSafeHttpUrl(st.videoUrl) && (
                                    <video src={st.videoUrl} controls muted className="w-56 h-32 rounded border border-[#d8c38a]" />
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* Leader Executor Assignment & Executor Reporting */}
                            <div className="bg-white rounded-xl p-3.5 border border-[#d8c38a] space-y-2.5">
                              <div>
                                <span className="font-semibold">Assigned Executors: </span>
                                {g.assignedNames.length > 0 ? g.assignedNames.join(', ') : 'None assigned yet'}
                              </div>

                              {isLeader && (
                                <div className="space-y-2 pt-1 border-t border-[#efe7cf]">
                                  <div className="font-semibold">Leader Assign Associates / Scope Leaders:</div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {activeAssociates.map((m) => {
                                      const checked = selectedAssignUids.includes(m.uid);
                                      return (
                                        <button
                                          key={m.uid}
                                          type="button"
                                          onClick={() =>
                                            setAssignDrafts((prev) => {
                                              const cur = prev[g.id] ?? g.assignedUids;
                                              return {
                                                ...prev,
                                                [g.id]: cur.includes(m.uid)
                                                  ? cur.filter((id) => id !== m.uid)
                                                  : [...cur, m.uid],
                                              };
                                            })
                                          }
                                          className={`px-2 py-1 rounded border font-semibold cursor-pointer ${
                                            checked ? 'gold-accent-btn' : 'bg-white border-[#d8c38a]'
                                          }`}
                                        >
                                          {checked ? '✓ ' : '+ '}
                                          {m.displayName} ({m.role.replace('_', ' ')})
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      onClick={() => void handleLeaderAssignExecutors(g, selectedAssignUids)}
                                      className="gold-accent-btn px-3 py-1 rounded font-semibold cursor-pointer"
                                    >
                                      Save Assignments
                                    </button>
                                  </div>
                                </div>
                              )}

                              {(isAssigned || isLeader) && (
                                <div className="space-y-2 pt-1 border-t border-[#efe7cf]">
                                  <input
                                    type="text"
                                    value={execReportDrafts[g.id] ?? g.executionReport ?? ''}
                                    onChange={(e) =>
                                      setExecReportDrafts((p) => ({ ...p, [g.id]: e.target.value }))
                                    }
                                    placeholder="Report execution progress / deliverables to association leader..."
                                    className="w-full px-2.5 py-1.5 rounded border border-[#d8c38a]"
                                  />
                                  <div className="flex flex-wrap gap-2">
                                    {isAssigned && g.executionStatus !== 'confirmed_complete' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => void handleUpdateGuideExecution(g, 'in_progress')}
                                          className="px-3 py-1 rounded bg-white border border-[#d8c38a] font-semibold cursor-pointer"
                                        >
                                          Report In Progress
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleUpdateGuideExecution(g, 'submitted_complete')}
                                          className="gold-accent-btn px-3 py-1 rounded font-semibold cursor-pointer"
                                        >
                                          Mark Complete (Report to Leader)
                                        </button>
                                      </>
                                    )}
                                    {isLeader && g.executionStatus !== 'confirmed_complete' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleUpdateGuideExecution(g, 'confirmed_complete')}
                                        className="gold-accent-btn px-3 py-1 rounded font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Confirm Completion</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Comments & Replies */}
                            <div className="space-y-2 pt-2 border-t border-[#d8c38a]">
                              <div className="font-semibold">Discussion & Replies ({comments.length})</div>
                              {comments.map((c) => (
                                <div
                                  key={c.id}
                                  className={`bg-white rounded-lg p-2.5 border border-[#d8c38a] space-y-1 ${
                                    c.parentCommentId ? 'ml-6 border-l-4 border-l-[#c59b38]' : ''
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <UserAvatarBadge
                                      uid={c.authorUid}
                                      almodearUid={c.authorAlmodearUid}
                                      name={c.authorName}
                                      members={members}
                                      onSelectProfile={onSelectProfile}
                                      size="xs"
                                    />
                                    {isActiveAssociate && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplyTargets((p) => ({ ...p, [g.id]: c.id }))
                                        }
                                        className="underline text-[11px] font-semibold cursor-pointer"
                                      >
                                        Reply
                                      </button>
                                    )}
                                  </div>
                                  <p>{c.body}</p>
                                </div>
                              ))}
                              {isActiveAssociate && (
                                <div className="space-y-1">
                                  {replyTargets[g.id] && (
                                    <div className="text-[11px] text-[#8a681c] flex items-center gap-2">
                                      <span>Replying to comment</span>
                                      <button
                                        type="button"
                                        onClick={() => setReplyTargets((p) => ({ ...p, [g.id]: null }))}
                                        className="underline cursor-pointer"
                                      >
                                        Cancel Reply
                                      </button>
                                    </div>
                                  )}
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={commentInputs[g.id] || ''}
                                      onChange={(e) =>
                                        setCommentInputs((p) => ({ ...p, [g.id]: e.target.value }))
                                      }
                                      placeholder="Write a comment or reply..."
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleAddGuideComment(g.id)}
                                      className="gold-accent-btn px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                                    >
                                      Post
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </section>
                  </div>
                )}

                {/* TAB 4: SCOPE LEADER OPEN CHAT & POLLS */}
                {activeTab === 'chat' && (
                  <section className="gold-container rounded-xl p-5 space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold">Open Association & Area Scope Chat + Polls</h3>
                        <p className="text-[#5a4e36]">
                          {myLedScopes.length > 0
                            ? 'Scope Leader channel active: share polls, links, images, videos, and documents with all members or your scope.'
                            : 'Communicate with all association members or switch into any area scope channel.'}
                        </p>
                      </div>

                      <select
                        value={chatTargetScopeId}
                        onChange={(e) => setChatTargetScopeId(e.target.value)}
                        className="px-3 py-2 rounded-lg bg-white border border-[#d8c38a] font-semibold"
                      >
                        <option value="all">All Association Channel</option>
                        {selectedAssoc.scopes.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            Scope: {sc.scope.toUpperCase()} ({sc.district || sc.city || sc.country}) · Leader: {sc.leaderName}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Chat Messages Stream */}
                    <div className="bg-white rounded-xl border border-[#d8c38a] p-4 max-h-96 overflow-y-auto space-y-3">
                      {visibleChatMessages.length === 0 ? (
                        <p className="text-center text-[#5a4e36] py-6">
                          No messages in this channel yet. Post a message, media attachment, or poll below.
                        </p>
                      ) : (
                        visibleChatMessages.map((msg) => {
                          const myPollVote = pollVotes.find(
                            (v) => v.messageId === msg.id && v.voterUid === userProfile?.uid
                          );
                          return (
                            <div key={msg.id} className="rounded-xl p-3 border border-[#e4d5ab] bg-[#fbf8ef] space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <UserAvatarBadge
                                  uid={msg.senderUid}
                                  almodearUid={msg.senderAlmodearUid}
                                  name={msg.senderName}
                                  members={members}
                                  onSelectProfile={onSelectProfile}
                                  size="xs"
                                />
                                <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-[#d8c38a]">
                                  {msg.messageType}
                                </span>
                              </div>

                              {msg.messageType === 'poll' && msg.pollOptions ? (
                                <div className="space-y-2 pt-1">
                                  <div className="font-bold text-sm flex items-center gap-1.5">
                                    <BarChart3 className="w-4 h-4 text-[#8a681c]" />
                                    <span>{msg.pollQuestion || msg.body}</span>
                                  </div>
                                  <div className="space-y-1.5">
                                    {msg.pollOptions.map((opt) => {
                                      const voted = myPollVote?.optionId === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          disabled={!isActiveAssociate}
                                          onClick={() => void handleVotePoll(msg, opt.id)}
                                          className={`w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between cursor-pointer ${
                                            voted ? 'gold-accent-btn font-bold' : 'bg-white border-[#d8c38a]'
                                          }`}
                                        >
                                          <span>{opt.label}</span>
                                          <span className="font-mono-tabular font-bold">{opt.voteCount} votes</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {msg.body && <p>{msg.body}</p>}
                                  {isSafeHttpUrl(msg.mediaUrl) && (
                                    <div className="pt-1">
                                      {msg.messageType === 'image' ? (
                                        <img src={msg.mediaUrl} alt="Chat attachment" referrerPolicy="no-referrer" className="max-h-48 rounded-lg border border-[#d8c38a]" />
                                      ) : msg.messageType === 'video' ? (
                                        <video src={msg.mediaUrl} controls muted className="max-h-52 rounded-lg border border-[#d8c38a]" />
                                      ) : (
                                        <a
                                          href={msg.mediaUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 font-semibold underline text-[#8a681c]"
                                        >
                                          <span>Open {msg.messageType === 'document' ? 'Document' : 'Link'}</span>
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Composer */}
                    {isActiveAssociate && (
                      <form onSubmit={handleSendScopeChat} className="space-y-2.5 bg-white rounded-xl p-3.5 border border-[#d8c38a]">
                        <div className="flex flex-wrap gap-1.5">
                          {(['text', 'poll', 'link', 'image', 'video', 'document'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setChatMsgType(t)}
                              className={`px-2.5 py-1 rounded capitalize font-semibold cursor-pointer ${
                                chatMsgType === t ? 'gold-accent-btn' : 'bg-white border border-[#d8c38a]'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>

                        {chatMsgType === 'poll' ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              required
                              value={pollQuestion}
                              onChange={(e) => setPollQuestion(e.target.value)}
                              placeholder="Poll question..."
                              className="w-full px-3 py-2 rounded-lg border border-[#d8c38a]"
                            />
                            <textarea
                              rows={3}
                              required
                              value={pollOptionsText}
                              onChange={(e) => setPollOptionsText(e.target.value)}
                              placeholder="One option per line (up to 6 options)..."
                              className="w-full px-3 py-2 rounded-lg border border-[#d8c38a]"
                            />
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {chatMsgType !== 'text' && (
                              <input
                                type="url"
                                required
                                value={chatMediaUrl}
                                onChange={(e) => setChatMediaUrl(e.target.value)}
                                placeholder={`Enter ${chatMsgType} URL (https://...)`}
                                className="w-full px-3 py-2 rounded-lg border border-[#d8c38a]"
                              />
                            )}
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={chatBody}
                                onChange={(e) => setChatBody(e.target.value)}
                                placeholder="Write message to scope or all association..."
                                className="flex-1 px-3 py-2 rounded-lg border border-[#d8c38a]"
                              />
                              <button type="submit" className="gold-accent-btn px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer">
                                <Send className="w-3.5 h-3.5" />
                                <span>Send</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {chatMsgType === 'poll' && (
                          <button type="submit" className="gold-accent-btn px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>Publish Poll</span>
                          </button>
                        )}
                      </form>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
