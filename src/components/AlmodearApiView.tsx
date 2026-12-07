import { FormEvent, useEffect, useState } from 'react';
import { Code2, Play, Webhook, ChevronDown, ChevronRight, Plus, Copy, Check } from 'lucide-react';
import { extractFriendlyErrorMessage, getAlmodearAuthHeaders } from '../lib/apiAuth';
import {
  AlmodearApiEndpoint,
  ApiOperationRecord,
  ApiOperationType,
  BLUEPRINT_LIMITS,
  ProfileTarget,
  UserProfile,
} from '../types';
import { UserAvatarBadge } from './UserAvatarBadge';

interface AlmodearApiViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  apis: AlmodearApiEndpoint[];
  operations: ApiOperationRecord[];
  onCreateApi: (params: {
    label: string;
    webhookUrl: string;
    enabledOperations: ApiOperationType[];
  }) => Promise<AlmodearApiEndpoint>;
  onRecordOperation: (op: Omit<ApiOperationRecord, 'id' | 'createdAt'>) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

const API_OPERATIONS_META: { id: ApiOperationType; label: string; endpoint: string }[] = [
  { id: 'availability_log', label: 'Time Availability Log', endpoint: '/api/almodear/:uid/availability' },
  { id: 'client_time_log', label: 'Client Time Log', endpoint: '/api/almodear/:uid/client-logs' },
  { id: 'p2p_payment', label: 'Person 2 Person Payment (w/ Item #)', endpoint: '/api/almodear/:uid/p2p-payment' },
  { id: 'c2p_payment', label: 'Clients to Person Payment (w/ Item #)', endpoint: '/api/almodear/:uid/c2p-payment' },
  { id: 'order_payment', label: 'Order Payment (Item # & Count)', endpoint: '/api/almodear/:uid/order-payment' },
  { id: 'order_confirmation', label: 'Order Confirmation under UID', endpoint: '/api/almodear/:uid/order-confirmation' },
  { id: 'subscription_cycle', label: 'Subscription Payment Cycle', endpoint: '/api/almodear/:uid/subscriptions' },
  { id: 'subscription_cancel', label: 'Cancel Subscription Next Due', endpoint: '/api/almodear/:uid/subscriptions/:subId/cancel' },
  { id: 'service_location', label: 'Service Location', endpoint: '/api/almodear/:uid/location' },
  { id: 'external_trigger', label: 'External Service Trigger Listener', endpoint: '/api/almodear/webhook/trigger' },
];

export function AlmodearApiView({
  userProfile,
  isSignedIn,
  members,
  apis,
  operations,
  onCreateApi,
  onRecordOperation,
  onSelectProfile,
  onRequireSignIn,
}: AlmodearApiViewProps) {
  const [label, setLabel] = useState('Primary Service & Commerce Orchestrator');
  const [webhookUrl, setWebhookUrl] = useState('https://partner-platform.example/hooks/almodear');
  const [selectedOps, setSelectedOps] = useState<ApiOperationType[]>([
    'availability_log',
    'client_time_log',
    'p2p_payment',
    'order_payment',
    'order_confirmation',
    'subscription_cycle',
    'subscription_cancel',
    'service_location',
    'external_trigger',
  ]);
  const [creating, setCreating] = useState(false);

  const [expandedCodeIds, setExpandedCodeIds] = useState<Record<string, boolean>>({});
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);

  // Configurable simulator payload fields
  const [extPlatform, setExtPlatform] = useState('UrbanCare Dispatch');
  const [extServiceTitle, setExtServiceTitle] = useState('Electrical & Solar Maintenance');
  const [extEventName, setExtEventName] = useState('service.booked');
  const [simTargetUid, setSimTargetUid] = useState('ALM-2');
  const [simItemNumber, setSimItemNumber] = useState('ITEM-1');
  const [simItemTitle, setSimItemTitle] = useState('Solar Panel & Inverter Inspection');
  const [simItemCount, setSimItemCount] = useState(2);

  useEffect(() => {
    if (!userProfile) return;
    if (!simTargetUid || simTargetUid === userProfile.almodearUid) {
      const other = members.find((m) => m.almodearUid && m.almodearUid !== userProfile.almodearUid);
      setSimTargetUid(other?.almodearUid || (userProfile.almodearUid === 'ALM-1' ? 'ALM-2' : 'ALM-1'));
    }
  }, [userProfile, members, simTargetUid]);

  const toggleOpSelection = (op: ApiOperationType) => {
    setSelectedOps((prev) =>
      prev.includes(op) ? prev.filter((item) => item !== op) : [...prev, op].slice(0, 10)
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (label.trim().length < 2) return;
    setCreating(true);
    try {
      const created = await onCreateApi({
        label: label.trim().slice(0, BLUEPRINT_LIMITS.API_LABEL_MAX),
        webhookUrl: webhookUrl.trim().slice(0, BLUEPRINT_LIMITS.WEBHOOK_MAX),
        enabledOperations: selectedOps,
      });
      setExpandedCodeIds((prev) => ({ ...prev, [created.id]: true }));
      setExpandedLogIds((prev) => ({ ...prev, [created.id]: true }));
    } catch (err) {
      setTestResult(extractFriendlyErrorMessage(err, 'Unable to create Almodear API endpoint.'));
    } finally {
      setCreating(false);
    }
  };

  const runLiveEndpointTest = async (api: AlmodearApiEndpoint, opType: ApiOperationType) => {
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }

    const uid = api.ownerAlmodearUid;
    let url = `/api/almodear/${uid}/availability`;
    let body: Record<string, unknown> = {
      apiId: api.id,
      actorName: userProfile.displayName,
      isOnline: true,
      durationMinutes: 45,
    };

    const safeCount = Number.isFinite(simItemCount) && simItemCount >= 1 ? Math.floor(simItemCount) : 1;

    if (opType === 'client_time_log') {
      url = `/api/almodear/${uid}/client-logs`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        targetAlmodearUid: simTargetUid.trim(),
        targetName: 'Partner Member',
        durationMinutes: 60,
        demandTier: 'hard',
      };
    } else if (opType === 'p2p_payment') {
      url = `/api/almodear/${uid}/p2p-payment`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        targetAlmodearUid: simTargetUid.trim(),
        targetName: 'Partner Member',
        hoursAmount: 2,
        usdValue: 100,
        itemNumber: simItemNumber.trim(),
        itemTitle: simItemTitle.trim(),
        itemCount: safeCount,
      };
    } else if (opType === 'c2p_payment') {
      url = `/api/almodear/${uid}/c2p-payment`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        clientCount: 3,
        totalHours: 4,
        totalUsd: 200,
        itemNumber: simItemNumber.trim(),
        itemTitle: simItemTitle.trim(),
        itemCount: safeCount,
      };
    } else if (opType === 'order_payment') {
      url = `/api/almodear/${uid}/order-payment`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        targetAlmodearUid: simTargetUid.trim(),
        targetName: 'Seller Member',
        itemNumber: simItemNumber.trim(),
        itemTitle: simItemTitle.trim(),
        itemCount: safeCount,
        paymentMode: 'one_time',
        hoursAmount: 4,
        usdValue: 200,
      };
    } else if (opType === 'order_confirmation') {
      url = `/api/almodear/${uid}/order-confirmation`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        orderId: `ORD-${Date.now().toString().slice(-6)}`,
        itemNumber: simItemNumber.trim(),
        itemTitle: simItemTitle.trim(),
        itemCount: safeCount,
        targetAlmodearUid: simTargetUid.trim(),
        targetName: 'Seller Member',
      };
    } else if (opType === 'subscription_cycle') {
      url = `/api/almodear/${uid}/subscriptions`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        targetAlmodearUid: simTargetUid.trim(),
        targetName: 'Provider Member',
        itemNumber: simItemNumber.trim(),
        title: simItemTitle.trim(),
        interval: 'monthly',
        hoursPerCycle: 4,
      };
    } else if (opType === 'subscription_cancel') {
      url = `/api/almodear/${uid}/subscriptions/sub_demo_1/cancel`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        title: simItemTitle.trim(),
        nextDueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      };
    } else if (opType === 'service_location') {
      url = `/api/almodear/${uid}/location`;
      body = {
        apiId: api.id,
        actorName: userProfile.displayName,
        lat: userProfile.lat,
        lng: userProfile.lng,
        scope: 'district',
        district: userProfile.district,
        city: userProfile.city,
        country: userProfile.country,
      };
    } else if (opType === 'external_trigger') {
      url = '/api/almodear/webhook/trigger';
      body = {
        apiId: api.id,
        almodearUid: uid,
        actorName: userProfile.displayName,
        externalPlatform: extPlatform,
        serviceTitle: extServiceTitle,
        eventName: extEventName,
      };
    }

    try {
      const headers = await getAlmodearAuthHeaders(userProfile.almodearUid);
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (res.ok && data.operation) {
        await onRecordOperation({
          apiId: api.id,
          ownerUid: api.ownerUid,
          actorUid: userProfile.uid,
          actorAlmodearUid: userProfile.almodearUid,
          actorName: userProfile.displayName,
          targetAlmodearUid: data.operation.targetAlmodearUid,
          targetName: data.operation.targetName,
          itemNumber: data.operation.itemNumber,
          itemTitle: data.operation.itemTitle,
          itemCount: data.operation.itemCount,
          operationType: opType,
          payloadSummary: String(data.operation.payloadSummary).slice(
            0,
            BLUEPRINT_LIMITS.PAYLOAD_SUMMARY_MAX
          ),
          status: 'success',
        });
        setTestResult(`Executed ${opType} on ${url} -> ${data.operation.payloadSummary}`);
        setExpandedLogIds((prev) => ({ ...prev, [api.id]: true }));
      } else {
        setTestResult(`API error: ${data.error || res.statusText}`);
      }
    } catch (err) {
      setTestResult(extractFriendlyErrorMessage(err, 'Failed to execute Almodear API operation.'));
    }
  };

  const buildCodeSnippet = (api: AlmodearApiEndpoint) => {
    const origin = window.location.origin;
    const displayToken = api.ownerUid === userProfile?.uid ? api.apiKeyToken : 'YOUR_ALM_API_TOKEN';
    return `// Almodear API Integration — UID ${api.ownerAlmodearUid} (${api.ownerName})
const ALMODEAR_UID = "${api.ownerAlmodearUid}";
const API_TOKEN = "${displayToken}";

// 1. Order Payment with Item Number & Count (blocks same UID self-orders)
await fetch("${origin}/api/almodear/" + ALMODEAR_UID + "/order-payment", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + API_TOKEN },
  body: JSON.stringify({
    apiId: "${api.id}",
    actorName: "${api.ownerName}",
    targetAlmodearUid: "${simTargetUid}",
    targetName: "Seller Name",
    itemNumber: "${simItemNumber}",
    itemTitle: "${simItemTitle}",
    itemCount: ${simItemCount},
    paymentMode: "one_time",
    hoursAmount: 4,
    usdValue: 200
  })
});

// 2. Order Confirmation under Buyer UID
await fetch("${origin}/api/almodear/" + ALMODEAR_UID + "/order-confirmation", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + API_TOKEN },
  body: JSON.stringify({
    apiId: "${api.id}",
    actorName: "${api.ownerName}",
    orderId: "ORD-1001",
    itemNumber: "${simItemNumber}",
    itemTitle: "${simItemTitle}",
    itemCount: ${simItemCount}
  })
});

// 3. Subscriptions & Cancel From Next Due Payment
await fetch("${origin}/api/almodear/" + ALMODEAR_UID + "/subscriptions/SUB_ID/cancel", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + API_TOKEN },
  body: JSON.stringify({ apiId: "${api.id}", actorName: "${api.ownerName}", title: "${simItemTitle}", nextDueDate: "2027-01-01" })
});

// 4. Availability, Client Logs & Location
await fetch("${origin}/api/almodear/" + ALMODEAR_UID + "/availability", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + API_TOKEN },
  body: JSON.stringify({ apiId: "${api.id}", actorName: "${api.ownerName}", isOnline: true, durationMinutes: 60 })
});`;
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24 md:pb-12">
      <div className="border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <h1 className="text-2xl font-bold tracking-tight">Almodear API · Item Orders, Confirmations & Subscriptions</h1>
        <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
          Generate UID-initiated APIs covering Item Number payments, Buyer Order Confirmations, Subscriptions & Cancellations, Time Availability, Client Logs, and Webhooks.
        </p>
      </div>

      {/* Generate New Almodear API */}
      <section className="gold-container rounded-xl p-5 lg:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="w-5 h-5 text-[#8a681c]" />
            <h2 className="text-base font-semibold">Generate Almodear API Endpoint</h2>
          </div>
          <span className="font-mono-tabular text-xs font-semibold px-2.5 py-1 rounded-md bg-white border border-[#d8c38a]">
            UID: {userProfile?.almodearUid || 'Sign in to bind UID'}
          </span>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">API Label</label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.API_LABEL_MAX}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">External Platform Listener URL</label>
              <input
                type="url"
                maxLength={BLUEPRINT_LIMITS.WEBHOOK_MAX}
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-2">Included Almodear API Capabilities</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {API_OPERATIONS_META.map((op) => (
                <label
                  key={op.id}
                  className="flex items-start gap-2 bg-white rounded-lg p-2.5 border border-[#d8c38a] text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedOps.includes(op.id)}
                    onChange={() => toggleOpSelection(op.id)}
                    className="mt-0.5 accent-[#c59b38]"
                  />
                  <div>
                    <div className="font-semibold">{op.label}</div>
                    <div className="font-mono-tabular text-[10px] text-[#6e5c31]">{op.endpoint}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="gold-accent-btn px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? 'Generating...' : 'Generate Almodear API'}</span>
          </button>
        </form>
      </section>

      {/* Item Payment & External Trigger Test Configuration */}
      <section className="rounded-xl border border-[#e5decb] dark:border-[#34363c] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Webhook className="w-4 h-4 text-[#c59b38]" />
          <h2 className="text-sm font-semibold">API Payload & Item Number Test Parameters</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Target UID</label>
            <input
              type="text"
              value={simTargetUid}
              onChange={(e) => setSimTargetUid(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Item Number</label>
            <input
              type="text"
              value={simItemNumber}
              onChange={(e) => setSimItemNumber(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Item Title</label>
            <input
              type="text"
              value={simItemTitle}
              onChange={(e) => setSimItemTitle(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Item Count</label>
            <input
              type="number"
              min={1}
              value={Number.isFinite(simItemCount) ? simItemCount : ''}
              onChange={(e) => setSimItemCount(e.target.value === '' ? 1 : Number(e.target.value))}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">External Platform</label>
            <input
              type="text"
              value={extPlatform}
              onChange={(e) => setExtPlatform(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Service Title</label>
            <input
              type="text"
              value={extServiceTitle}
              onChange={(e) => setExtServiceTitle(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Trigger Event</label>
            <input
              type="text"
              value={extEventName}
              onChange={(e) => setExtEventName(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[#d8c38a] bg-white text-[#111111] font-mono-tabular"
            />
          </div>
        </div>
        {testResult && (
          <div className="gold-container rounded-lg p-3 text-xs font-mono-tabular">
            {testResult}
          </div>
        )}
      </section>

      {/* Generated Almodear APIs List */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Generated Almodear APIs ({apis.length})</h2>

        {apis.length === 0 ? (
          <div className="gold-container-muted rounded-xl p-6 text-sm">
            No generated Almodear APIs yet. Create one above to receive collapsible code and operation logs by User UID, Names, and Item Numbers.
          </div>
        ) : (
          <div className="space-y-4">
            {apis.map((api) => {
              const codeOpen = Boolean(expandedCodeIds[api.id]);
              const logsOpen = Boolean(expandedLogIds[api.id]);
              const apiOps = operations.filter((op) => op.apiId === api.id);
              const snippet = buildCodeSnippet(api);

              return (
                <article key={api.id} className="gold-container rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <UserAvatarBadge
                          uid={api.ownerUid}
                          almodearUid={api.ownerAlmodearUid}
                          name={api.ownerName}
                          members={members}
                          onSelectProfile={onSelectProfile}
                          size="sm"
                        />
                        <span className="font-mono-tabular text-xs text-[#5a4e36]">
                          · Token: {api.apiKeyToken.slice(0, 12)}...
                        </span>
                      </div>
                      <h3 className="text-base font-bold">{api.label}</h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {api.enabledOperations.map((opType) => (
                        <button
                          key={opType}
                          type="button"
                          onClick={() => void runLiveEndpointTest(api, opType)}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a] hover:bg-[#fbf8ef] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title={`Execute ${opType}`}
                        >
                          <Play className="w-3 h-3 text-[#9e7b2f]" />
                          <span>{opType.replace(/_/g, ' ')}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Collapsible Code Section */}
                  <div className="bg-white rounded-lg border border-[#d8c38a] overflow-hidden">
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#fbf8ef] border-b border-[#e4d5ab]">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCodeIds((prev) => ({ ...prev, [api.id]: !prev[api.id] }))
                        }
                        className="flex items-center gap-2 text-xs font-semibold cursor-pointer"
                      >
                        {codeOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        <span>Collapsible Almodear API Code</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(snippet);
                          setCopiedId(api.id);
                          window.setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="text-xs font-semibold inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-[#d8c38a] cursor-pointer"
                      >
                        {copiedId === api.id ? <Check className="w-3 h-3 text-[#16a34a]" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === api.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    {codeOpen && (
                      <pre className="p-4 text-[11px] font-mono-tabular overflow-x-auto bg-[#1e1f22] text-[#f6f6f7] leading-relaxed">
                        {snippet}
                      </pre>
                    )}
                  </div>

                  {/* Collapsible Record of Operations */}
                  <div className="bg-white rounded-lg border border-[#d8c38a] overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedLogIds((prev) => ({ ...prev, [api.id]: !prev[api.id] }))
                      }
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#fbf8ef] text-xs font-semibold cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {logsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        <span>Record of Operations by User UID, Names & Items ({apiOps.length})</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#6e5c31]">
                        {api.ownerAlmodearUid}
                      </span>
                    </button>

                    {logsOpen && (
                      <div className="p-3 border-t border-[#e4d5ab]">
                        {apiOps.length === 0 ? (
                          <p className="text-xs text-[#5a4e36]">
                            No operations recorded yet. Click any action button above to trigger and log an operation.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="text-[11px] text-[#5a4e36] border-b border-[#e4d5ab]">
                                <tr>
                                  <th className="py-1.5 pr-3">Actor Name & UID</th>
                                  <th className="py-1.5 pr-3">Target Name & UID</th>
                                  <th className="py-1.5 pr-3">Item & Count</th>
                                  <th className="py-1.5 pr-3">Operation</th>
                                  <th className="py-1.5 pr-3">Summary</th>
                                  <th className="py-1.5 text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#efe7cf]">
                                {apiOps.map((op) => {
                                  const targetMember = op.targetAlmodearUid
                                    ? members.find((m) => m.almodearUid === op.targetAlmodearUid)
                                    : undefined;
                                  return (
                                  <tr key={op.id}>
                                    <td className="py-2 pr-3">
                                      <UserAvatarBadge
                                        uid={op.actorUid}
                                        almodearUid={op.actorAlmodearUid}
                                        name={op.actorName}
                                        members={members}
                                        onSelectProfile={onSelectProfile}
                                        size="xs"
                                      />
                                    </td>
                                    <td className="py-2 pr-3">
                                      {op.targetName || op.targetAlmodearUid ? (
                                        <UserAvatarBadge
                                          uid={targetMember?.uid || op.targetAlmodearUid || op.ownerUid}
                                          almodearUid={op.targetAlmodearUid}
                                          name={op.targetName || 'Target'}
                                          members={members}
                                          onSelectProfile={onSelectProfile}
                                          size="xs"
                                        />
                                      ) : (
                                        <span className="text-[#8a7d60]">—</span>
                                      )}
                                    </td>
                                    <td className="py-2 pr-3 font-mono-tabular text-[11px]">
                                      {op.itemNumber ? `${op.itemNumber} ×${op.itemCount ?? 1}` : '—'}
                                    </td>
                                    <td className="py-2 pr-3 font-mono-tabular text-[11px]">{op.operationType}</td>
                                    <td className="py-2 pr-3">{op.payloadSummary}</td>
                                    <td className="py-2 text-right font-semibold uppercase text-[11px]">
                                      {op.status}
                                    </td>
                                  </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
