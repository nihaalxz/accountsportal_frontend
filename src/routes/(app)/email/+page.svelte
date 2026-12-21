<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { formatDateTime } from '$lib/formatters/date';
  import { currentUser, hasRole } from '$lib/stores/auth';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    Mail,
    Inbox,
    Star,
    Send,
    FileEdit,
    Trash2,
    Search,
    RefreshCw,
    PenSquare,
    Paperclip,
    Reply,
    ReplyAll,
    Forward,
    ChevronLeft,
    ChevronRight,
    Download,
    X,
    Loader2,
    ShieldCheck,
    Lock,
    Server,
    LogOut,
    Eye,
    EyeOff,
    MailOpen,
    AlertCircle,
    Plus,
    Check,
    Sparkles
  } from 'lucide-svelte';
  import {
    getEmailAccountStatus,
    setDefaultEmailAccount,
    startGoogleEmailOAuth,
    connectImapEmailAccount,
    disconnectEmailAccount,
    getEmailFolders,
    listEmailMessages,
    getEmailMessage,
    downloadEmailAttachment,
    sendEmailMessage,
    saveEmailDraft,
    updateEmailFlags,
    moveEmailToTrash,
    deleteEmailPermanently,
    getAiEmailStatus,
    generateAiEmailDraft,
    getNotificationEmailLogs,
    type EmailAccountStatus,
    type EmailFolder,
    type EmailFoldersCount,
    type EmailMessageSummary,
    type EmailMessageDetail,
    type AiEmailStatus,
    type AiDraftMode,
    type NotificationEmailLog
  } from '$features/email/api/email-api';

  const isMasterAccountant = $derived(!!$currentUser && hasRole('master_accountant'));
  let activeView = $state<'mailbox' | 'system_logs'>('mailbox');

  // System Notification Email Logs State (Master Accountant only)
  let emailLogs = $state<NotificationEmailLog[]>([]);
  let loadingEmailLogs = $state(false);
  let emailLogsError = $state('');
  let logsSearch = $state('');
  let logsStatusFilter = $state('');
  let logsServiceFilter = $state('');
  let logsPage = $state(1);
  const logsPageSize = 25;
  let logsTotalCount = $state(0);
  let logsTotalPages = $state(0);
  let selectedLogPreview = $state<NotificationEmailLog | null>(null);

  async function loadEmailLogs(targetPage = logsPage) {
    if (!isMasterAccountant) return;
    loadingEmailLogs = true;
    emailLogsError = '';
    try {
      const res = await getNotificationEmailLogs({
        serviceType: logsServiceFilter || undefined,
        status: logsStatusFilter || undefined,
        search: logsSearch || undefined,
        page: targetPage,
        pageSize: logsPageSize
      });
      emailLogs = res.items ?? [];
      logsPage = res.page ?? targetPage;
      logsTotalCount = res.totalCount ?? 0;
      logsTotalPages = res.totalPages ?? 0;
    } catch (err: any) {
      emailLogsError = err?.detail || err?.message || 'Failed to load system notification email logs.';
    } finally {
      loadingEmailLogs = false;
    }
  }

  function switchView(view: 'mailbox' | 'system_logs') {
    activeView = view;
    if (view === 'system_logs' && isMasterAccountant) {
      loadEmailLogs(1);
    }
  }

  function formatServiceLabel(serviceType: string): string {
    const norm = (serviceType || '').toLowerCase();
    if (norm.includes('visa')) return 'Visa';
    if (norm.includes('vfs')) return 'VFS';
    if (norm.includes('flight')) return 'Flight';
    if (norm.includes('hotel')) return 'Hotel';
    if (norm.includes('holiday')) return 'Holiday';
    if (norm.includes('transport')) return 'Transport';
    if (norm.includes('other')) return 'Other Service';
    if (norm.includes('receipt')) return 'Receipt';
    if (norm.includes('lead')) return 'Lead Reminder';
    return serviceType || '—';
  }

  function statusBadgeClasses(status: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'sent') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    if (s === 'failed') return 'bg-destructive/15 text-destructive border-destructive/30';
    if (s === 'skipped') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
  }

  // Account & Onboarding State
  let loadingAccount = $state(true);
  let accountStatus = $state<EmailAccountStatus | null>(null);
  let selectedAccountId = $state<number | null>(null);
  let showAddAccountModal = $state(false);
  let switchingAccount = $state(false);
  let accountError = $state('');

  let imapPreset = $state<'company_mail' | 'gmail_app' | 'custom'>('company_mail');
  let imapEmail = $state('');
  let imapDisplayName = $state('');
  let imapPassword = $state('');
  let showPassword = $state(false);
  let showAdvanced = $state(false);
  let imapHost = $state('sales.texastravels.bh');
  let imapPort = $state(993);
  let imapUseSsl = $state(true);
  let smtpHost = $state('sales.texastravels.bh');
  let smtpPort = $state(465);
  let smtpUseSsl = $state(true);
  let connectingImap = $state(false);
  let connectingGoogle = $state(false);

  // Mailbox State
  let activeFolder = $state<EmailFolder>('inbox');
  let foldersCount = $state<EmailFoldersCount>({ inboxUnread: 0, draftsCount: 0 });
  let messages = $state<EmailMessageSummary[]>([]);
  let loadingMessages = $state(false);
  let mailError = $state('');
  let searchQuery = $state('');
  let currentPage = $state(1);
  const pageSize = 25;
  let totalCount = $state(0);
  let hasMore = $state(false);

  // Reader State
  let selectedSummary = $state<EmailMessageSummary | null>(null);
  let selectedDetail = $state<EmailMessageDetail | null>(null);
  let loadingDetail = $state(false);

  // Compose / Reply / Draft Modal State
  let showCompose = $state(false);
  let composeTo = $state('');
  let composeCc = $state('');
  let composeBcc = $state('');
  let showCcBcc = $state(false);
  let composeSubject = $state('');
  let composeBody = $state('');
  let composeInReplyTo = $state<string | null>(null);
  let composeThreadId = $state<string | null>(null);
  let composeDraftId = $state<string | null>(null);
  let composeAttachments = $state<File[]>([]);
  let composeFromAccountId = $state<number | null>(null);
  let sendingEmail = $state(false);
  let savingDraft = $state(false);
  let composeError = $state('');
  let actionToast = $state('');

  // AI Draft Assistant (Texas AI)
  let showAiPanel = $state(true);
  let aiStatus = $state<AiEmailStatus | null>(null);
  let loadingAiStatus = $state(false);
  let aiGenerating = $state(false);
  let aiPrompt = $state('');
  let aiTone = $state('professional');
  let aiModel = $state('');
  let aiReplyContext = $state('');
  let aiRecipientName = $state('');
  let aiError = $state('');

  const AI_PRESETS = [
    { label: 'Visa update', prompt: 'Update the customer politely on their visa application progress and next steps.' },
    { label: 'Quote follow-up', prompt: 'Follow up kindly on the travel quotation we sent and ask if they want to confirm.' },
    { label: 'Payment reminder', prompt: 'Send a courteous reminder regarding pending booking payment so we can finalize.' },
    { label: 'Booking confirmed', prompt: 'Confirm that the travel booking is completed and thank the customer.' }
  ];

  async function refreshAiStatus() {
    loadingAiStatus = true;
    try {
      aiStatus = await getAiEmailStatus();
      if (!aiModel && aiStatus.configuredModel) {
        aiModel = aiStatus.configuredModel;
      }
    } catch {
      aiStatus = {
        isAvailable: false,
        endpoint: '',
        configuredModel: 'Texas AI',
        availableModels: [],
        error: 'Unable to check Texas AI status.'
      };
    } finally {
      loadingAiStatus = false;
    }
  }

  async function runAiAssist(mode: AiDraftMode, customPrompt?: string) {
    const promptToUse = (customPrompt ?? aiPrompt).trim();
    if ((mode === 'draft' || mode === 'reply') && !promptToUse) {
      aiError = 'Enter a brief note telling the AI what to write.';
      return;
    }
    aiGenerating = true;
    aiError = '';
    try {
      const fromAcc = accountStatus?.accounts?.find(a => a.id === (composeFromAccountId ?? selectedAccountId));
      const senderName = fromAcc?.displayName || $currentUser?.name || 'Texas Travels Accounts Team';
      const effectiveMode: AiDraftMode = mode === 'draft' && aiReplyContext ? 'reply' : mode;
      const res = await generateAiEmailDraft({
        mode: effectiveMode,
        prompt: promptToUse || undefined,
        tone: aiTone,
        currentSubject: composeSubject.trim() || undefined,
        currentBody: composeBody.trim() || undefined,
        replyContext: aiReplyContext || undefined,
        recipientName: aiRecipientName || undefined,
        senderName,
        model: aiModel || undefined
      });
      if (res.subject && (!composeSubject.trim() || effectiveMode === 'draft' || effectiveMode.startsWith('translate_'))) {
        composeSubject = res.subject;
      }
      if (effectiveMode === 'reply' && aiReplyContext && composeBody.includes('--- On ')) {
        const idx = composeBody.indexOf('\n\n--- On ');
        composeBody = `${res.body}${composeBody.slice(idx)}`;
      } else {
        composeBody = res.body;
      }
      showToast('Drafted with Texas AI');
    } catch (err: any) {
      aiError = err?.detail || err?.message || 'AI generation failed.';
    } finally {
      aiGenerating = false;
    }
  }

  function showToast(msg: string) {
    actionToast = msg;
    setTimeout(() => {
      if (actionToast === msg) actionToast = '';
    }, 3500);
  }

  function applyPreset(preset: 'company_mail' | 'gmail_app' | 'custom') {
    imapPreset = preset;
    accountError = '';
    if (preset === 'company_mail') {
      const d = accountStatus?.companyMailDefaults;
      imapHost = d?.imapHost ?? 'sales.texastravels.bh';
      imapPort = d?.imapPort ?? 993;
      imapUseSsl = d?.imapUseSsl ?? true;
      smtpHost = d?.smtpHost ?? 'sales.texastravels.bh';
      smtpPort = d?.smtpPort ?? 465;
      smtpUseSsl = d?.smtpUseSsl ?? true;
      showAdvanced = false;
    } else if (preset === 'gmail_app') {
      imapHost = 'imap.gmail.com';
      imapPort = 993;
      imapUseSsl = true;
      smtpHost = 'smtp.gmail.com';
      smtpPort = 465;
      smtpUseSsl = true;
      showAdvanced = false;
    } else {
      imapHost = '';
      imapPort = 993;
      imapUseSsl = true;
      smtpHost = '';
      smtpPort = 465;
      smtpUseSsl = true;
      showAdvanced = true;
    }
  }

  async function loadAccountAndMailbox(preferredAccountId?: number | null) {
    loadingAccount = true;
    accountError = '';
    try {
      const targetId = preferredAccountId ?? selectedAccountId;
      accountStatus = await getEmailAccountStatus(targetId);
      selectedAccountId = accountStatus?.activeAccountId ?? null;
      if (accountStatus?.companyMailDefaults && imapPreset === 'company_mail') {
        imapHost = accountStatus.companyMailDefaults.imapHost;
        imapPort = accountStatus.companyMailDefaults.imapPort;
        imapUseSsl = accountStatus.companyMailDefaults.imapUseSsl;
        smtpHost = accountStatus.companyMailDefaults.smtpHost;
        smtpPort = accountStatus.companyMailDefaults.smtpPort;
        smtpUseSsl = accountStatus.companyMailDefaults.smtpUseSsl;
      }
      if (accountStatus?.isConnected) {
        await Promise.all([refreshFolders(), loadMessages(1)]);
      }
    } catch (err: any) {
      accountError = err?.detail || err?.message || 'Failed to load email account status.';
    } finally {
      loadingAccount = false;
    }
  }

  onMount(() => {
    const connectedParam = $page.url.searchParams.get('connected');
    const urlAccountId = Number($page.url.searchParams.get('accountId'));
    if (connectedParam === 'google') {
      showToast('Google / Gmail account connected!');
    }
    loadAccountAndMailbox(Number.isFinite(urlAccountId) && urlAccountId > 0 ? urlAccountId : null);
  });

  async function switchAccount(accountId: number) {
    if (switchingAccount || selectedAccountId === accountId) return;
    switchingAccount = true;
    mailError = '';
    selectedSummary = null;
    selectedDetail = null;
    searchQuery = '';
    activeFolder = 'inbox';
    try {
      accountStatus = await setDefaultEmailAccount(accountId);
      selectedAccountId = accountStatus.activeAccountId ?? accountId;
      showToast(`Switched to ${accountStatus.emailAddress}`);
      await Promise.all([refreshFolders(), loadMessages(1)]);
    } catch (err: any) {
      mailError = err?.detail || err?.message || 'Failed to switch email account.';
    } finally {
      switchingAccount = false;
    }
  }

  function openAddAccount() {
    accountError = '';
    imapEmail = '';
    imapPassword = '';
    applyPreset('company_mail');
    showAddAccountModal = true;
  }

  async function handleGoogleConnect() {
    if (!accountStatus?.googleOAuthConfigured) {
      accountError = 'Google OAuth keys are not configured on the server yet. Please use Gmail App Password or Company Mail on the right.';
      return;
    }
    connectingGoogle = true;
    accountError = '';
    try {
      const res = await startGoogleEmailOAuth(window.location.origin);
      if (!res?.authUrl || typeof res.authUrl !== 'string') {
        throw new Error('Server did not return a valid Google OAuth authorization URL.');
      }
      window.location.href = res.authUrl;
    } catch (err: any) {
      accountError = err?.detail || err?.message || 'Unable to start Google OAuth.';
      connectingGoogle = false;
    }
  }

  async function handleImapConnect(e: SubmitEvent) {
    e.preventDefault();
    if (!imapEmail.trim() || !imapPassword) {
      accountError = 'Please enter both your email address and password.';
      return;
    }
    connectingImap = true;
    accountError = '';
    try {
      accountStatus = await connectImapEmailAccount({
        preset: imapPreset,
        emailAddress: imapEmail.trim(),
        password: imapPassword,
        displayName: imapDisplayName.trim() || undefined,
        imapHost: imapHost.trim() || undefined,
        imapPort,
        imapUseSsl,
        smtpHost: smtpHost.trim() || undefined,
        smtpPort,
        smtpUseSsl
      });
      selectedAccountId = accountStatus.activeAccountId ?? null;
      imapPassword = '';
      showAddAccountModal = false;
      activeFolder = 'inbox';
      selectedSummary = null;
      selectedDetail = null;
      searchQuery = '';
      showToast(`Connected ${accountStatus.emailAddress}!`);
      await Promise.all([refreshFolders(), loadMessages(1)]);
    } catch (err: any) {
      accountError = err?.detail || err?.message || 'Failed to connect. Please check your email, password, and server settings.';
    } finally {
      connectingImap = false;
    }
  }

  async function handleDisconnect(targetAccountId?: number | null) {
    const idToRemove = targetAccountId ?? selectedAccountId;
    const label = accountStatus?.accounts?.find(a => a.id === idToRemove)?.emailAddress ?? accountStatus?.emailAddress ?? 'this email account';
    if (!confirm(`Disconnect ${label} from Sales Portal?`)) return;
    await disconnectEmailAccount(idToRemove);
    selectedSummary = null;
    selectedDetail = null;
    messages = [];
    selectedAccountId = null;
    showToast(`Disconnected ${label}.`);
    await loadAccountAndMailbox(null);
  }

  async function refreshFolders() {
    try {
      foldersCount = await getEmailFolders(selectedAccountId);
    } catch {
      // Non-fatal
    }
  }

  async function loadMessages(targetPage = 1) {
    loadingMessages = true;
    mailError = '';
    currentPage = targetPage;
    try {
      const res = await listEmailMessages({
        folder: activeFolder,
        page: currentPage,
        pageSize,
        q: searchQuery,
        accountId: selectedAccountId
      });
      messages = res.items;
      totalCount = res.totalCount;
      hasMore = res.hasMore;
    } catch (err: any) {
      mailError = err?.detail || err?.message || 'Failed to load emails.';
    } finally {
      loadingMessages = false;
    }
  }

  function selectFolder(folder: EmailFolder) {
    activeFolder = folder;
    selectedSummary = null;
    selectedDetail = null;
    loadMessages(1);
  }

  async function openMessage(msg: EmailMessageSummary) {
    selectedSummary = msg;
    loadingDetail = true;
    selectedDetail = null;
    try {
      const detail = await getEmailMessage(activeFolder, msg.id, true, selectedAccountId);
      selectedDetail = detail;

      // If opening a Draft, open it directly in Compose modal
      if (activeFolder === 'drafts') {
        openDraftInCompose(detail);
        return;
      }

      if (!msg.isRead) {
        msg.isRead = true;
        messages = [...messages];
        refreshFolders();
      }
    } catch (err: any) {
      mailError = err?.detail || err?.message || 'Failed to load email content.';
    } finally {
      loadingDetail = false;
    }
  }

  function openNewCompose() {
    composeFromAccountId = selectedAccountId ?? accountStatus?.activeAccountId ?? null;
    composeTo = '';
    composeCc = '';
    composeBcc = '';
    showCcBcc = false;
    composeSubject = '';
    composeBody = '';
    composeInReplyTo = null;
    composeThreadId = null;
    composeDraftId = null;
    composeAttachments = [];
    composeError = '';
    aiPrompt = '';
    aiReplyContext = '';
    aiRecipientName = '';
    aiError = '';
    showCompose = true;
    if (!aiStatus) refreshAiStatus();
  }

  function openDraftInCompose(detail: EmailMessageDetail) {
    composeFromAccountId = selectedAccountId ?? accountStatus?.activeAccountId ?? null;
    composeTo = detail.to || '';
    composeCc = detail.cc || '';
    composeBcc = detail.bcc || '';
    showCcBcc = Boolean(detail.cc || detail.bcc);
    composeSubject = detail.subject === '(No Subject)' ? '' : detail.subject;
    composeBody = detail.textBody || stripHtml(detail.htmlBody || '');
    composeInReplyTo = null;
    composeThreadId = detail.threadId || null;
    composeDraftId = detail.id;
    composeAttachments = [];
    composeError = '';
    aiPrompt = '';
    aiReplyContext = '';
    aiRecipientName = '';
    aiError = '';
    showCompose = true;
    if (!aiStatus) refreshAiStatus();
  }

  function openReply(all = false) {
    if (!selectedDetail) return;
    composeFromAccountId = selectedAccountId ?? accountStatus?.activeAccountId ?? null;
    const myEmail = (accountStatus?.emailAddress || '').toLowerCase();
    composeTo = selectedDetail.from;
    if (all && selectedDetail.cc) {
      const extra = [selectedDetail.to, selectedDetail.cc]
        .join(',')
        .split(',')
        .map(s => s.trim())
        .filter(s => s && !s.toLowerCase().includes(myEmail) && !s.toLowerCase().includes(selectedDetail!.from.toLowerCase()));
      composeCc = extra.join(', ');
      showCcBcc = Boolean(composeCc);
    } else {
      composeCc = '';
      showCcBcc = false;
    }
    composeBcc = '';
    composeSubject = selectedDetail.subject.startsWith('Re:') ? selectedDetail.subject : `Re: ${selectedDetail.subject}`;
    const origText = selectedDetail.textBody || stripHtml(selectedDetail.htmlBody || '');
    composeBody = `\n\n--- On ${formatDateTime(selectedDetail.dateUtc)}, ${selectedDetail.fromName || selectedDetail.from} wrote: ---\n${origText}`;
    composeInReplyTo = selectedDetail.messageIdHeader || null;
    composeThreadId = selectedDetail.threadId || null;
    composeDraftId = null;
    composeAttachments = [];
    composeError = '';
    aiPrompt = '';
    aiReplyContext = origText;
    aiRecipientName = selectedDetail.fromName || selectedDetail.from;
    aiError = '';
    showCompose = true;
    if (!aiStatus) refreshAiStatus();
  }

  function openForward() {
    if (!selectedDetail) return;
    composeFromAccountId = selectedAccountId ?? accountStatus?.activeAccountId ?? null;
    composeTo = '';
    composeCc = '';
    composeBcc = '';
    showCcBcc = false;
    composeSubject = selectedDetail.subject.startsWith('Fwd:') ? selectedDetail.subject : `Fwd: ${selectedDetail.subject}`;
    const origText = selectedDetail.textBody || stripHtml(selectedDetail.htmlBody || '');
    composeBody = `\n\n---------- Forwarded message ---------\nFrom: ${selectedDetail.fromName} <${selectedDetail.from}>\nDate: ${formatDateTime(selectedDetail.dateUtc)}\nSubject: ${selectedDetail.subject}\n\n${origText}`;
    composeInReplyTo = null;
    composeThreadId = null;
    composeDraftId = null;
    composeAttachments = [];
    composeError = '';
    aiPrompt = '';
    aiReplyContext = '';
    aiRecipientName = '';
    aiError = '';
    showCompose = true;
    if (!aiStatus) refreshAiStatus();
  }

  async function handleSendEmail(e: SubmitEvent) {
    e.preventDefault();
    if (!composeTo.trim()) {
      composeError = 'Please enter at least one recipient in "To".';
      return;
    }
    sendingEmail = true;
    composeError = '';
    try {
      const html = composeBody.replace(/\n/g, '<br/>');
      const targetAccountId = composeFromAccountId ?? selectedAccountId;
      await sendEmailMessage({
        to: composeTo.trim(),
        cc: composeCc.trim() || undefined,
        bcc: composeBcc.trim() || undefined,
        subject: composeSubject.trim() || '(No Subject)',
        htmlBody: html,
        textBody: composeBody,
        inReplyTo: composeInReplyTo,
        threadId: composeThreadId,
        draftIdToDelete: composeDraftId,
        attachments: composeAttachments,
        accountId: targetAccountId
      });
      showCompose = false;
      showToast('Email sent successfully!');
      await Promise.all([refreshFolders(), loadMessages(currentPage)]);
    } catch (err: any) {
      composeError = err?.detail || err?.message || 'Failed to send email.';
    } finally {
      sendingEmail = false;
    }
  }

  async function handleSaveDraft() {
    savingDraft = true;
    composeError = '';
    try {
      const res = await saveEmailDraft({
        draftId: composeDraftId,
        to: composeTo.trim(),
        cc: composeCc.trim() || undefined,
        bcc: composeBcc.trim() || undefined,
        subject: composeSubject.trim(),
        htmlBody: composeBody.replace(/\n/g, '<br/>'),
        textBody: composeBody,
        attachments: composeAttachments,
        accountId: composeFromAccountId ?? selectedAccountId
      });
      composeDraftId = res.draftId;
      showToast('Draft saved.');
      await refreshFolders();
      if (activeFolder === 'drafts') await loadMessages(currentPage);
    } catch (err: any) {
      composeError = err?.detail || err?.message || 'Failed to save draft.';
    } finally {
      savingDraft = false;
    }
  }

  async function toggleStar(msg: EmailMessageSummary, e?: Event) {
    e?.stopPropagation();
    const next = !msg.isStarred;
    msg.isStarred = next;
    messages = [...messages];
    if (selectedDetail && selectedDetail.id === msg.id) {
      selectedDetail = { ...selectedDetail, isStarred: next };
    }
    try {
      await updateEmailFlags(activeFolder, msg.id, { isStarred: next }, selectedAccountId);
    } catch {
      msg.isStarred = !next;
      messages = [...messages];
    }
  }

  async function toggleRead(msg: EmailMessageSummary) {
    const next = !msg.isRead;
    msg.isRead = next;
    messages = [...messages];
    if (selectedDetail && selectedDetail.id === msg.id) {
      selectedDetail = { ...selectedDetail, isRead: next };
    }
    await updateEmailFlags(activeFolder, msg.id, { isRead: next }, selectedAccountId);
    refreshFolders();
  }

  async function handleDelete(msg: EmailMessageSummary, e?: Event) {
    e?.stopPropagation();
    try {
      if (activeFolder === 'trash') {
        await deleteEmailPermanently(activeFolder, msg.id, selectedAccountId);
        showToast('Message permanently deleted.');
      } else {
        await moveEmailToTrash(activeFolder, msg.id, selectedAccountId);
        showToast('Moved to Trash.');
      }
      if (selectedDetail?.id === msg.id) {
        selectedDetail = null;
        selectedSummary = null;
      }
      await Promise.all([refreshFolders(), loadMessages(currentPage)]);
    } catch (err: any) {
      mailError = err?.detail || err?.message || 'Delete failed.';
    }
  }

  function handleFileSelect(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      composeAttachments = [...composeAttachments, ...Array.from(input.files)];
      input.value = '';
    }
  }

  function stripHtml(html: string): string {
    return html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function buildSandboxedHtml(html: string): string {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>*,*::before,*::after{box-sizing:border-box;}html,body{margin:0;padding:0;background:#ffffff;}body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.55;color:#1f2937;padding:16px;word-break:break-word;overflow-x:auto;}img{max-width:100%;height:auto;}a{color:#2563eb;}</style></head><body>${html}</body></html>`;
  }

  function formatBytes(bytes: number): string {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
</script>

<div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 border-b border-border pb-5 mb-6">
  <div class="min-w-0 flex-1">
    <h1 class="text-3xl font-bold tracking-tight text-foreground">Email</h1>
    <p class="text-sm text-muted-foreground mt-1.5">
      Private accounts mailbox — send, receive, star, and manage drafts.
    </p>
  </div>

  {#if isMasterAccountant || (activeView === 'mailbox' && accountStatus?.isConnected)}
    <div class="flex flex-wrap items-center gap-2 xl:flex-nowrap xl:justify-end shrink-0">
      {#if isMasterAccountant}
        <div class="inline-flex h-8 items-center rounded-lg border border-border bg-muted/40 p-0.5 shrink-0">
          <button
            type="button"
            onclick={() => switchView('mailbox')}
            class="inline-flex h-full items-center gap-1.5 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer {activeView === 'mailbox' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
          >
            <Mail class="h-3.5 w-3.5 shrink-0" />
            <span>Mailbox</span>
          </button>
          <button
            type="button"
            onclick={() => switchView('system_logs')}
            class="inline-flex h-full items-center gap-1.5 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer {activeView === 'system_logs' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
          >
            <ShieldCheck class="h-3.5 w-3.5 shrink-0" />
            <span>System Email Logs</span>
          </button>
        </div>
      {/if}

      {#if activeView === 'mailbox' && accountStatus?.isConnected}
        {#if (accountStatus.accounts?.length ?? 0) > 1}
          <select
            aria-label="Switch active email account"
            value={selectedAccountId ?? accountStatus.activeAccountId ?? ''}
            onchange={(e) => {
              const id = Number((e.currentTarget as HTMLSelectElement).value);
              if (id) switchAccount(id);
            }}
            disabled={switchingAccount}
            class="h-8 max-w-[220px] rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground shrink-0 focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {#each accountStatus.accounts ?? [] as acc (acc.id)}
              <option value={acc.id}>
                {acc.provider === 'Google' ? 'Gmail: ' : 'IMAP: '}{acc.emailAddress}
              </option>
            {/each}
          </select>
        {:else}
          <span class="hidden sm:inline-flex h-8 max-w-[220px] items-center gap-1.5 text-xs px-2.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-medium whitespace-nowrap shrink-0">
            <Lock class="h-3 w-3 shrink-0" />
            <span class="truncate">{accountStatus.emailAddress}</span>
          </span>
        {/if}
        <Button variant="outline" size="sm" onclick={openAddAccount} class="h-8 gap-1.5 text-xs whitespace-nowrap shrink-0 cursor-pointer">
          <Plus class="h-3.5 w-3.5 shrink-0" />
          <span>Add Account</span>
        </Button>
        <Button variant="outline" size="sm" onclick={() => handleDisconnect(selectedAccountId)} class="h-8 gap-1.5 text-xs whitespace-nowrap shrink-0 cursor-pointer">
          <LogOut class="h-3.5 w-3.5 shrink-0" />
          <span>Disconnect</span>
        </Button>
      {/if}
    </div>
  {/if}
</div>

{#snippet connectionCards()}
  {#if accountError}
    <Alert.Root variant="destructive">
      <AlertCircle class="h-4 w-4" />
      <Alert.Title>Connection Failed</Alert.Title>
      <Alert.Description class="text-xs mt-1">{accountError}</Alert.Description>
    </Alert.Root>
  {/if}

  <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
    <!-- Option A: Google OAuth -->
    <Card class="border-2 border-border hover:border-primary/40 transition-colors flex flex-col justify-between">
      <CardHeader>
        <div class="h-10 w-10 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mb-2">
          <Mail class="h-5 w-5" />
        </div>
        <CardTitle class="text-base">Connect with Google (@gmail.com)</CardTitle>
        <p class="text-xs text-muted-foreground">
          One-click sign-in for personal Gmail or Google Workspace accounts. Syncs Inbox, Starred, Sent, Drafts, and Trash.
        </p>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="flex items-center gap-2 text-[11px] text-muted-foreground bg-muted/40 p-3 rounded-lg border border-border/60">
          <ShieldCheck class="h-4 w-4 text-emerald-600 shrink-0" />
          <span>Your inbox is 100% private. Only your login can access your emails.</span>
        </div>

        <Button
          onclick={handleGoogleConnect}
          disabled={connectingGoogle || !accountStatus?.googleOAuthConfigured}
          class="w-full gap-2 bg-primary text-primary-foreground"
        >
          {#if connectingGoogle}
            <Loader2 class="h-4 w-4 animate-spin" />
            <span>Redirecting to Google...</span>
          {:else if accountStatus && !accountStatus.googleOAuthConfigured}
            <Mail class="h-4 w-4" />
            <span>Google OAuth Not Configured</span>
          {:else}
            <Mail class="h-4 w-4" />
            <span>Continue with Google</span>
          {/if}
        </Button>

        {#if accountStatus && !accountStatus.googleOAuthConfigured}
          <div class="space-y-2">
            <p class="text-[11px] text-amber-600 dark:text-amber-400">
              Server Google OAuth keys are not configured yet. You can still connect <strong>@gmail.com</strong> right away using <strong>Gmail App Password</strong> on the right.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="w-full text-xs"
              onclick={() => applyPreset('gmail_app')}
            >
              Use Gmail App Password Instead →
            </Button>
          </div>
        {/if}
      </CardContent>
    </Card>

    <!-- Option B: Company Mail / Gmail App Password / Custom IMAP -->
    <Card class="border-2 border-border">
      <CardHeader class="pb-3">
        <div class="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2">
          <Server class="h-5 w-5" />
        </div>
        <CardTitle class="text-base">Company Mail or App Password</CardTitle>
        <p class="text-xs text-muted-foreground">
          Just enter your email and password—server details are pre-filled automatically.
        </p>
      </CardHeader>
      <CardContent>
        <!-- Preset Pills -->
        <div class="flex flex-wrap gap-1.5 mb-4">
          <Button
            type="button"
            size="sm"
            variant={imapPreset === 'company_mail' ? 'default' : 'outline'}
            class="h-7 text-xs"
            onclick={() => applyPreset('company_mail')}
          >
            Company Mail
          </Button>
          <Button
            type="button"
            size="sm"
            variant={imapPreset === 'gmail_app' ? 'default' : 'outline'}
            class="h-7 text-xs"
            onclick={() => applyPreset('gmail_app')}
          >
            Gmail App Password
          </Button>
          <Button
            type="button"
            size="sm"
            variant={imapPreset === 'custom' ? 'default' : 'outline'}
            class="h-7 text-xs"
            onclick={() => applyPreset('custom')}
          >
            Custom IMAP
          </Button>
        </div>

        {#if imapPreset === 'gmail_app'}
          <div class="mb-3 p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-800 dark:text-blue-300">
            Enable 2-Step Verification in your Google Account, then generate a 16-character <strong>App Password</strong> and paste it below.
          </div>
        {/if}

        <form onsubmit={handleImapConnect} class="space-y-3">
          <div>
            <label for="imapEmail" class="text-xs font-semibold text-muted-foreground block mb-1">Email Address *</label>
            <Input
              id="imapEmail"
              type="email"
              bind:value={imapEmail}
              placeholder={imapPreset === 'gmail_app' ? 'name@gmail.com' : 'you@sales.texastravels.bh'}
              required
            />
          </div>

          <div>
            <label for="imapPass" class="text-xs font-semibold text-muted-foreground block mb-1">
              {imapPreset === 'gmail_app' ? '16-Character App Password *' : 'Email Password *'}
            </label>
            <div class="relative">
              <Input
                id="imapPass"
                type={showPassword ? 'text' : 'password'}
                bind:value={imapPassword}
                placeholder="••••••••••••"
                required
                class="pr-9"
              />
              <button
                type="button"
                onclick={() => showPassword = !showPassword}
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {#if showPassword}
                  <EyeOff class="h-4 w-4" />
                {:else}
                  <Eye class="h-4 w-4" />
                {/if}
              </button>
            </div>
          </div>

          <button
            type="button"
            onclick={() => showAdvanced = !showAdvanced}
            class="text-[11px] text-primary hover:underline font-medium"
          >
            {showAdvanced ? 'Hide' : 'Show'} advanced server settings ({imapHost}:{imapPort})
          </button>

          {#if showAdvanced}
            <div class="grid grid-cols-2 gap-2.5 p-3 rounded-lg bg-muted/30 border border-border text-xs">
              <div>
                <label class="text-[11px] text-muted-foreground block mb-1">IMAP Host</label>
                <Input bind:value={imapHost} placeholder="imap.example.com" class="h-8 text-xs" />
              </div>
              <div>
                <label class="text-[11px] text-muted-foreground block mb-1">IMAP Port</label>
                <Input type="number" bind:value={imapPort} class="h-8 text-xs" />
              </div>
              <div>
                <label class="text-[11px] text-muted-foreground block mb-1">SMTP Host</label>
                <Input bind:value={smtpHost} placeholder="smtp.example.com" class="h-8 text-xs" />
              </div>
              <div>
                <label class="text-[11px] text-muted-foreground block mb-1">SMTP Port</label>
                <Input type="number" bind:value={smtpPort} class="h-8 text-xs" />
              </div>
            </div>
          {/if}

          <Button type="submit" disabled={connectingImap} class="w-full gap-2">
            {#if connectingImap}
              <Loader2 class="h-4 w-4 animate-spin" />
              <span>Testing & Connecting...</span>
            {:else}
              <span>Test & Connect Mailbox</span>
            {/if}
          </Button>
        </form>
      </CardContent>
    </Card>
  </div>
{/snippet}

{#if actionToast}
  <div class="mb-4 px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between">
    <span>{actionToast}</span>
    <button type="button" onclick={() => actionToast = ''} class="hover:opacity-75">✕</button>
  </div>
{/if}

{#if isMasterAccountant && activeView === 'system_logs'}
  <!-- ─── Master Accountant Only: System Notification Email Delivery Logs ─── -->
  <div class="space-y-4">
    {#if emailLogsError}
      <Alert.Root variant="destructive">
        <AlertCircle class="h-4 w-4" />
        <Alert.Description class="text-xs">{emailLogsError}</Alert.Description>
      </Alert.Root>
    {/if}

    <Card class="py-0 gap-0 overflow-hidden">
      <div class="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-card">
        <div>
          <h2 class="text-sm font-bold text-foreground">Automated Notification Email Logs</h2>
          <p class="text-[11px] text-muted-foreground">
            Master Accountant view — track whether automated booking &amp; status emails (with visa applicant names) were sent, failed, or skipped.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative w-56 sm:w-64">
            <Search class="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Doc #, applicant, email..."
              bind:value={logsSearch}
              onkeydown={(e) => { if (e.key === 'Enter') loadEmailLogs(1); }}
              class="h-8 text-xs pl-8"
            />
          </div>

          <select
            aria-label="Filter by delivery status"
            bind:value={logsStatusFilter}
            onchange={() => loadEmailLogs(1)}
            class="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
          >
            <option value="">All Statuses</option>
            <option value="Sent">Sent</option>
            <option value="Failed">Failed</option>
            <option value="Skipped">Skipped</option>
            <option value="Pending">Pending</option>
          </select>

          <select
            aria-label="Filter by service type"
            bind:value={logsServiceFilter}
            onchange={() => loadEmailLogs(1)}
            class="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
          >
            <option value="">All Services</option>
            <option value="visa_application">Visa</option>
            <option value="vfs_appointment">VFS</option>
            <option value="flight_booking">Flight</option>
            <option value="hotel_booking">Hotel</option>
            <option value="holiday_package">Holiday</option>
            <option value="transportation">Transport</option>
            <option value="other_service">Other Service</option>
            <option value="receipt">Receipt</option>
            <option value="lead_reminder">Lead Reminder</option>
          </select>

          <Button variant="outline" size="sm" class="h-8 text-xs gap-1.5" onclick={() => loadEmailLogs(logsPage)} disabled={loadingEmailLogs}>
            <RefreshCw class="h-3.5 w-3.5 {loadingEmailLogs ? 'animate-spin' : ''}" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-xs">
          <thead class="bg-muted/40 border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th class="text-left font-semibold px-4 py-2.5">Status</th>
              <th class="text-left font-semibold px-4 py-2.5">Service / Ref</th>
              <th class="text-left font-semibold px-4 py-2.5">Applicant(s)</th>
              <th class="text-left font-semibold px-4 py-2.5">Recipient</th>
              <th class="text-left font-semibold px-4 py-2.5">Subject / Error</th>
              <th class="text-left font-semibold px-4 py-2.5 whitespace-nowrap">Timestamp</th>
              <th class="text-right font-semibold px-4 py-2.5 whitespace-nowrap">Template</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#if loadingEmailLogs}
              <tr>
                <td colspan="7" class="p-6">
                  <div class="space-y-2">
                    {#each Array(5) as _}
                      <Skeleton class="h-10 w-full" />
                    {/each}
                  </div>
                </td>
              </tr>
            {:else if emailLogs.length === 0}
              <tr>
                <td colspan="7" class="p-10 text-center text-muted-foreground">
                  No notification email logs found matching the current filters.
                </td>
              </tr>
            {:else}
              {#each emailLogs as log (log.id)}
                <tr
                  onclick={() => (selectedLogPreview = log)}
                  class="hover:bg-muted/30 transition-colors align-top cursor-pointer"
                >
                  <td class="px-4 py-3 whitespace-nowrap">
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border {statusBadgeClasses(log.status)}">
                      {log.status}
                    </span>
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap">
                    <div class="font-semibold text-foreground">{formatServiceLabel(log.serviceType)}</div>
                    <div class="text-[11px] text-muted-foreground font-mono">
                      {log.documentNumber || `#${log.serviceId}`}
                    </div>
                    <div class="text-[10px] text-muted-foreground capitalize mt-0.5">
                      Event: {log.triggerEvent.replace(/_/g, ' ')}
                    </div>
                  </td>
                  <td class="px-4 py-3 max-w-[200px]">
                    <span class="text-foreground font-medium break-words">
                      {log.applicantNames || '—'}
                    </span>
                  </td>
                  <td class="px-4 py-3 max-w-[220px]">
                    <div class="flex items-center gap-1.5">
                      <span class="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-semibold">
                        {log.recipientType}
                      </span>
                      {#if log.recipientName}
                        <span class="font-medium text-foreground truncate">{log.recipientName}</span>
                      {/if}
                    </div>
                    <div class="text-[11px] text-muted-foreground truncate mt-0.5">
                      {log.recipientEmail || 'No email on record'}
                    </div>
                  </td>
                  <td class="px-4 py-3 max-w-[280px]">
                    <div class="text-foreground break-words">{log.subject}</div>
                    {#if log.errorMessage}
                      <div class="text-[11px] mt-1 px-2 py-1 rounded bg-destructive/10 text-destructive border border-destructive/20 break-words">
                        {log.errorMessage}
                      </div>
                    {/if}
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap text-[11px] text-muted-foreground">
                    {#if log.sentAt}
                      <div class="text-foreground font-medium">{formatDateTime(log.sentAt)}</div>
                      <div class="text-[10px]">Sent</div>
                    {:else}
                      <div>{formatDateTime(log.createdAt)}</div>
                      <div class="text-[10px]">Logged</div>
                    {/if}
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      class="h-7 px-2.5 text-[11px] gap-1 cursor-pointer whitespace-nowrap"
                      onclick={(e: MouseEvent) => {
                        e.stopPropagation();
                        selectedLogPreview = log;
                      }}
                    >
                      <Eye class="h-3 w-3 shrink-0" />
                      <span>View</span>
                    </Button>
                  </td>
                </tr>
              {/each}
            {/if}
          </tbody>
        </table>
      </div>

      <div class="px-4 py-2.5 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground bg-muted/10">
        <span>
          Page {logsPage}{logsTotalPages > 0 ? ` of ${logsTotalPages}` : ''} · {logsTotalCount} record{logsTotalCount === 1 ? '' : 's'}
        </span>
        <div class="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            class="h-7 w-7"
            disabled={logsPage <= 1 || loadingEmailLogs}
            onclick={() => loadEmailLogs(logsPage - 1)}
          >
            <ChevronLeft class="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            class="h-7 w-7"
            disabled={logsPage >= logsTotalPages || loadingEmailLogs}
            onclick={() => loadEmailLogs(logsPage + 1)}
          >
            <ChevronRight class="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  </div>
{:else if loadingAccount}
  <Card class="p-6 space-y-4">
    <Skeleton class="h-8 w-48" />
    <Skeleton class="h-40 w-full" />
  </Card>
{:else if !accountStatus?.isConnected}
  <!-- ─── Onboarding View: 2 Simple Ways to Connect ─── -->
  <div class="max-w-4xl mx-auto space-y-6">
    {@render connectionCards()}
  </div>
{:else}
  <!-- ─── Connected Gmail-Style Workspace ─── -->
  {#if mailError}
    <Alert.Root variant="destructive" class="mb-4">
      <AlertCircle class="h-4 w-4" />
      <Alert.Description class="text-xs">{mailError}</Alert.Description>
    </Alert.Root>
  {/if}

  <div class="grid grid-cols-1 lg:grid-cols-[210px_minmax(320px,380px)_1fr] gap-4 lg:h-[calc(100dvh-14.25rem)] lg:min-h-[420px]">
    <!-- Left Folder Sidebar -->
    <Card class="p-3 py-3 gap-1 flex flex-col lg:h-full">
      <Button onclick={openNewCompose} class="w-full gap-2 justify-center font-semibold mb-2 h-9">
        <PenSquare class="h-4 w-4" />
        <span>Compose</span>
      </Button>

      <div class="space-y-1">
        {#each [
          { id: 'inbox' as EmailFolder, label: 'Inbox', icon: Inbox, badge: foldersCount.inboxUnread },
          { id: 'starred' as EmailFolder, label: 'Starred', icon: Star, badge: 0 },
          { id: 'sent' as EmailFolder, label: 'Sent', icon: Send, badge: 0 },
          { id: 'drafts' as EmailFolder, label: 'Drafts', icon: FileEdit, badge: foldersCount.draftsCount },
          { id: 'trash' as EmailFolder, label: 'Trash', icon: Trash2, badge: 0 }
        ] as f}
          <button
            type="button"
            onclick={() => selectFolder(f.id)}
            class="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer {activeFolder === f.id ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
          >
            <span class="flex items-center gap-2.5">
              <f.icon class="h-4 w-4 shrink-0" />
              <span>{f.label}</span>
            </span>
            {#if f.badge > 0}
              <span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary text-primary-foreground">
                {f.badge}
              </span>
            {/if}
          </button>
        {/each}
      </div>

      <div class="mt-auto pt-3 border-t border-border/60 space-y-1.5">
        <div class="flex items-center justify-between px-1">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Mailboxes</span>
          <button
            type="button"
            onclick={openAddAccount}
            class="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
          >
            <Plus class="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>

        <div class="space-y-1 max-h-36 overflow-y-auto">
          {#each accountStatus.accounts ?? [] as acc (acc.id)}
            <button
              type="button"
              onclick={() => switchAccount(acc.id)}
              disabled={switchingAccount}
              title={acc.emailAddress}
              class="w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-left text-[11px] transition-colors cursor-pointer border {selectedAccountId === acc.id ? 'bg-primary/10 text-primary border-primary/25 font-semibold' : 'bg-muted/30 text-muted-foreground border-transparent hover:bg-muted hover:text-foreground'}"
            >
              <span class="flex items-center gap-1.5 min-w-0">
                <span class="h-4 w-4 rounded text-[9px] font-bold flex items-center justify-center shrink-0 {acc.provider === 'Google' ? 'bg-red-500/15 text-red-600' : 'bg-blue-500/15 text-blue-600'}">
                  {acc.provider === 'Google' ? 'G' : 'M'}
                </span>
                <span class="truncate">{acc.emailAddress}</span>
              </span>
              {#if selectedAccountId === acc.id}
                <Check class="h-3 w-3 shrink-0" />
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </Card>

    <!-- Message List Pane -->
    <Card class="py-0 gap-0 flex flex-col overflow-hidden h-[540px] lg:h-full">
      <div class="p-3 border-b border-border flex items-center gap-2 shrink-0 bg-card">
        <div class="relative flex-1">
          <Search class="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search {activeFolder}..."
            bind:value={searchQuery}
            onkeydown={(e) => { if (e.key === 'Enter') loadMessages(1); }}
            class="h-8 text-xs pl-8"
          />
        </div>
        <Button variant="outline" size="icon" class="h-8 w-8 shrink-0" onclick={() => loadMessages(currentPage)} title="Refresh">
          <RefreshCw class="h-3.5 w-3.5 {loadingMessages ? 'animate-spin' : ''}" />
        </Button>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto divide-y divide-border">
        {#if loadingMessages}
          <div class="p-4 space-y-3">
            {#each Array(6) as _}
              <Skeleton class="h-14 w-full" />
            {/each}
          </div>
        {:else if messages.length === 0}
          <div class="p-10 text-center text-xs text-muted-foreground">
            No emails in {activeFolder}.
          </div>
        {:else}
          {#each messages as msg (msg.id)}
            <div
              role="button"
              tabindex="0"
              onclick={() => openMessage(msg)}
              onkeydown={(e) => { if (e.key === 'Enter') openMessage(msg); }}
              class="px-3 py-2.5 hover:bg-muted/40 transition-colors cursor-pointer flex items-start gap-2.5 border-l-2 {selectedSummary?.id === msg.id ? 'bg-primary/5 border-l-primary' : 'border-l-transparent'} {!msg.isRead ? 'bg-muted/20' : ''}"
            >
              <button
                type="button"
                onclick={(e) => toggleStar(msg, e)}
                class="mt-0.5 text-muted-foreground hover:text-amber-500 shrink-0 cursor-pointer"
                title={msg.isStarred ? 'Unstar' : 'Star'}
              >
                <Star class="h-4 w-4 {msg.isStarred ? 'fill-amber-400 text-amber-400' : ''}" />
              </button>

              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs truncate {!msg.isRead ? 'font-bold text-foreground' : 'font-medium text-foreground/80'}">
                    {activeFolder === 'sent' ? `To: ${msg.to || '(No Recipient)'}` : (msg.fromName || msg.from)}
                  </span>
                  <div class="flex items-center gap-1.5 shrink-0">
                    {#if msg.hasAttachments}
                      <Paperclip class="h-3 w-3 text-muted-foreground" />
                    {/if}
                    <span class="text-[10px] text-muted-foreground whitespace-nowrap">
                      {formatDateTime(msg.dateUtc)}
                    </span>
                    <button
                      type="button"
                      onclick={(e) => handleDelete(msg, e)}
                      class="text-muted-foreground/60 hover:text-destructive p-0.5 rounded cursor-pointer"
                      title={activeFolder === 'trash' ? 'Delete forever' : 'Move to Trash'}
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div class="text-xs truncate mt-0.5 {!msg.isRead ? 'font-semibold text-foreground' : 'text-muted-foreground'}">
                  {msg.subject}
                </div>
                {#if msg.snippet}
                  <div class="text-[11px] text-muted-foreground/80 truncate mt-0.5">{msg.snippet}</div>
                {/if}
              </div>
            </div>
          {/each}
        {/if}
      </div>

      <div class="px-3 py-2 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground bg-muted/10 shrink-0">
        <span>Page {currentPage}{totalCount > 0 ? ` · ${totalCount} total` : ''}</span>
        <div class="flex items-center gap-1">
          <Button variant="outline" size="icon" class="h-7 w-7" disabled={currentPage <= 1 || loadingMessages} onclick={() => loadMessages(currentPage - 1)}>
            <ChevronLeft class="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="icon" class="h-7 w-7" disabled={!hasMore || loadingMessages} onclick={() => loadMessages(currentPage + 1)}>
            <ChevronRight class="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>

    <!-- Email Reader Pane -->
    <Card class="py-0 gap-0 flex flex-col overflow-hidden min-h-[540px] lg:h-full">
      {#if loadingDetail}
        <div class="p-6 space-y-4">
          <Skeleton class="h-7 w-3/4" />
          <Skeleton class="h-4 w-1/2" />
          <Skeleton class="h-64 w-full" />
        </div>
      {:else if !selectedDetail}
        <div class="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground gap-2">
          <MailOpen class="h-10 w-10 opacity-30" />
          <p class="text-sm font-medium">Select an email to read</p>
          <p class="text-xs">Or click <strong>Compose</strong> to send a new email.</p>
        </div>
      {:else}
        <div class="px-5 py-4 border-b border-border space-y-3 shrink-0 bg-card">
          <div class="flex items-start justify-between gap-3">
            <h2 class="text-base font-bold text-foreground leading-snug">{selectedDetail.subject}</h2>
            <div class="flex items-center gap-1 shrink-0">
              <Button variant="ghost" size="icon" class="h-8 w-8" onclick={() => selectedSummary && toggleStar(selectedSummary)} title="Star">
                <Star class="h-4 w-4 {selectedDetail.isStarred ? 'fill-amber-400 text-amber-400' : ''}" />
              </Button>
              <Button variant="ghost" size="icon" class="h-8 w-8" onclick={() => selectedSummary && toggleRead(selectedSummary)} title={selectedDetail.isRead ? 'Mark unread' : 'Mark read'}>
                <Mail class="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" class="h-8 w-8 text-destructive" onclick={() => selectedSummary && handleDelete(selectedSummary)} title="Delete">
                <Trash2 class="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="space-y-0.5 min-w-0">
              <div class="truncate">
                <span class="font-semibold text-foreground">{selectedDetail.fromName}</span>
                <span class="text-muted-foreground"> &lt;{selectedDetail.from}&gt;</span>
              </div>
              <div class="text-[11px] text-muted-foreground truncate">
                To: {selectedDetail.to}
                {#if selectedDetail.cc}
                  <span> · Cc: {selectedDetail.cc}</span>
                {/if}
              </div>
            </div>
            <span class="text-[11px] text-muted-foreground shrink-0">{formatDateTime(selectedDetail.dateUtc)}</span>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-0.5">
            <Button size="sm" variant="outline" class="h-7 text-xs gap-1.5" onclick={() => openReply(false)}>
              <Reply class="h-3.5 w-3.5" />
              <span>Reply</span>
            </Button>
            <Button size="sm" variant="outline" class="h-7 text-xs gap-1.5" onclick={() => openReply(true)}>
              <ReplyAll class="h-3.5 w-3.5" />
              <span>Reply All</span>
            </Button>
            <Button size="sm" variant="outline" class="h-7 text-xs gap-1.5" onclick={openForward}>
              <Forward class="h-3.5 w-3.5" />
              <span>Forward</span>
            </Button>
          </div>
        </div>

        {#if selectedDetail.attachments.length > 0}
          <div class="px-5 py-2.5 bg-muted/20 border-b border-border flex flex-wrap gap-2 shrink-0">
            {#each selectedDetail.attachments as att}
              <button
                type="button"
                onclick={() => downloadEmailAttachment(activeFolder, selectedDetail!.id, att.id, att.fileName, selectedAccountId)}
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-background border border-border hover:border-primary text-xs font-medium cursor-pointer"
              >
                <Download class="h-3 w-3 text-primary" />
                <span class="max-w-[180px] truncate">{att.fileName}</span>
                <span class="text-[10px] text-muted-foreground">({formatBytes(att.sizeBytes)})</span>
              </button>
            {/each}
          </div>
        {/if}

        {#if selectedDetail.htmlBody}
          <div class="flex-1 min-h-0 overflow-hidden bg-white">
            <iframe
              title="Email body"
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcdoc={buildSandboxedHtml(selectedDetail.htmlBody)}
              class="w-full h-full border-0 block"
            ></iframe>
          </div>
        {:else}
          <div class="flex-1 min-h-0 overflow-y-auto bg-white">
            <pre class="p-5 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">{selectedDetail.textBody || '(Empty message)'}</pre>
          </div>
        {/if}
      {/if}
    </Card>
  </div>
{/if}

<!-- ─── Compose / Reply / Draft Modal ─── -->
{#if showCompose}
  <div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
      <div class="px-5 py-3.5 border-b border-border flex items-center justify-between bg-muted/20">
        <div class="flex items-center gap-2.5">
          <h3 class="font-bold text-sm text-foreground">
            {composeDraftId ? 'Edit Draft' : (composeInReplyTo ? 'Reply' : 'New Message')}
          </h3>
          <button
            type="button"
            onclick={() => { showAiPanel = !showAiPanel; if (showAiPanel && !aiStatus) refreshAiStatus(); }}
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer {showAiPanel ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' : 'bg-muted text-muted-foreground border-border hover:text-foreground'}"
          >
            <Sparkles class="h-3 w-3" />
            <span>AI Assist</span>
          </button>
        </div>
        <button type="button" onclick={() => showCompose = false} class="text-muted-foreground hover:text-foreground cursor-pointer">
          <X class="h-4 w-4" />
        </button>
      </div>

      <form onsubmit={handleSendEmail} class="flex-1 overflow-y-auto p-5 space-y-3">
        {#if composeError}
          <Alert.Root variant="destructive">
            <Alert.Description class="text-xs">{composeError}</Alert.Description>
          </Alert.Root>
        {/if}

        {#if (accountStatus?.accounts?.length ?? 0) > 1 && !composeDraftId}
          <div class="flex items-center gap-2">
            <label for="composeFrom" class="text-xs font-medium text-muted-foreground w-12 shrink-0">From</label>
            <select
              id="composeFrom"
              bind:value={composeFromAccountId}
              class="flex-1 h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {#each accountStatus?.accounts ?? [] as acc (acc.id)}
                <option value={acc.id}>
                  {acc.emailAddress} ({acc.provider === 'Google' ? 'Google' : 'IMAP'})
                </option>
              {/each}
            </select>
          </div>
        {/if}

        <div class="flex items-center gap-2">
          <Input type="text" placeholder="To (comma-separated emails)" bind:value={composeTo} class="text-xs h-9" required />
          <Button type="button" variant="ghost" size="sm" class="text-xs shrink-0" onclick={() => showCcBcc = !showCcBcc}>
            Cc/Bcc
          </Button>
        </div>

        {#if showCcBcc}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input type="text" placeholder="Cc" bind:value={composeCc} class="text-xs h-9" />
            <Input type="text" placeholder="Bcc" bind:value={composeBcc} class="text-xs h-9" />
          </div>
        {/if}

        <Input type="text" placeholder="Subject" bind:value={composeSubject} class="text-xs h-9" />

        {#if showAiPanel}
          <div class="rounded-lg border border-violet-500/25 bg-violet-500/5 p-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                <Sparkles class="h-3.5 w-3.5" />
                <span>Texas AI Draft</span>
                {#if loadingAiStatus}
                  <span class="text-muted-foreground font-normal">· Checking...</span>
                {:else if aiStatus?.isAvailable}
                  <span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                    Ready
                  </span>
                {:else}
                  <button
                    type="button"
                    onclick={refreshAiStatus}
                    class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium hover:underline cursor-pointer"
                    title={aiStatus?.error || 'Click to re-check'}
                  >
                    Offline · Retry
                  </button>
                {/if}
              </div>

              <div class="flex items-center gap-1.5">
                <select
                  aria-label="Email tone"
                  bind:value={aiTone}
                  class="h-6 rounded border border-border bg-background px-1.5 text-[11px] text-foreground"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Concise</option>
                  <option value="formal">Formal</option>
                </select>
              </div>
            </div>

            {#if aiError}
              <div class="text-[11px] text-destructive bg-destructive/10 border border-destructive/20 rounded px-2.5 py-1.5">
                {aiError}
              </div>
            {:else if aiStatus && !aiStatus.isAvailable}
              <div class="text-[11px] text-amber-700 dark:text-amber-300">
                Texas AI is currently offline. Start the AI service or click Retry.
              </div>
            {/if}

            <div class="flex items-center gap-2">
              <Input
                type="text"
                bind:value={aiPrompt}
                placeholder={aiReplyContext ? 'Tell AI how to reply (e.g. confirm receipt, 3 working days)...' : 'Tell AI what to write (e.g. follow up on Schengen visa payment)...'}
                onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); runAiAssist(aiReplyContext ? 'reply' : 'draft'); } }}
                class="h-8 text-xs bg-background"
              />
              <Button
                type="button"
                size="sm"
                disabled={aiGenerating}
                onclick={() => runAiAssist(aiReplyContext ? 'reply' : 'draft')}
                class="h-8 text-xs gap-1.5 shrink-0 bg-violet-600 hover:bg-violet-700 text-white"
              >
                {#if aiGenerating}
                  <Loader2 class="h-3.5 w-3.5 animate-spin" />
                  <span>Drafting...</span>
                {:else}
                  <Sparkles class="h-3.5 w-3.5" />
                  <span>{aiReplyContext ? 'Smart Reply' : 'Draft'}</span>
                {/if}
              </Button>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              {#if !aiReplyContext}
                {#each AI_PRESETS as preset}
                  <button
                    type="button"
                    disabled={aiGenerating}
                    onclick={() => { aiPrompt = preset.prompt; runAiAssist('draft', preset.prompt); }}
                    class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-background border border-border hover:border-violet-500/50 text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50"
                  >
                    {preset.label}
                  </button>
                {/each}
                <span class="text-muted-foreground/40 text-xs">|</span>
              {/if}
              {#each [
                { mode: 'polish' as AiDraftMode, label: 'Polish' },
                { mode: 'shorten' as AiDraftMode, label: 'Shorten' },
                { mode: 'grammar' as AiDraftMode, label: 'Fix Grammar' },
                { mode: 'translate_ar' as AiDraftMode, label: 'To Arabic' },
                { mode: 'translate_en' as AiDraftMode, label: 'To English' }
              ] as action}
                <button
                  type="button"
                  disabled={aiGenerating || !composeBody.trim()}
                  onclick={() => runAiAssist(action.mode)}
                  class="px-2 py-0.5 rounded-md text-[10px] font-medium bg-background border border-border hover:border-violet-500/50 text-foreground disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  {action.label}
                </button>
              {/each}
            </div>
          </div>
        {/if}

        <textarea
          bind:value={composeBody}
          rows={9}
          placeholder="Write your email..."
          class="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        ></textarea>

        {#if composeAttachments.length > 0}
          <div class="flex flex-wrap gap-1.5">
            {#each composeAttachments as file, idx}
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted text-xs">
                <Paperclip class="h-3 w-3" />
                <span class="max-w-[160px] truncate">{file.name}</span>
                <button
                  type="button"
                  onclick={() => composeAttachments = composeAttachments.filter((_, i) => i !== idx)}
                  class="text-muted-foreground hover:text-destructive"
                >
                  ✕
                </button>
              </span>
            {/each}
          </div>
        {/if}

        <div class="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border hover:bg-muted text-xs font-medium cursor-pointer">
              <Paperclip class="h-3.5 w-3.5" />
              <span>Attach</span>
              <input type="file" multiple onchange={handleFileSelect} class="hidden" />
            </label>
            <Button type="button" variant="outline" size="sm" onclick={handleSaveDraft} disabled={savingDraft} class="text-xs gap-1.5">
              {#if savingDraft}
                <Loader2 class="h-3.5 w-3.5 animate-spin" />
              {:else}
                <FileEdit class="h-3.5 w-3.5" />
              {/if}
              <span>Save Draft</span>
            </Button>
          </div>

          <div class="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onclick={() => showCompose = false} class="text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={sendingEmail} class="text-xs gap-1.5">
              {#if sendingEmail}
                <Loader2 class="h-3.5 w-3.5 animate-spin" />
                <span>Sending...</span>
              {:else}
                <Send class="h-3.5 w-3.5" />
                <span>Send</span>
              {/if}
            </Button>
          </div>
        </div>
      </form>
    </div>
  </div>
{/if}

<!-- ─── Add Another Email Account Modal ─── -->
{#if showAddAccountModal}
  <div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
      <div class="px-5 py-3.5 border-b border-border flex items-center justify-between bg-muted/20">
        <div>
          <h3 class="font-bold text-sm text-foreground">Add Another Email Account</h3>
          <p class="text-[11px] text-muted-foreground">Connect Google (@gmail.com), Company Mail, or Custom IMAP alongside your existing mailbox.</p>
        </div>
        <button type="button" onclick={() => showAddAccountModal = false} class="text-muted-foreground hover:text-foreground cursor-pointer">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-5 space-y-4">
        {@render connectionCards()}
      </div>
    </div>
  </div>
{/if}

<!-- ─── System Email Template Preview Modal ─── -->
{#if selectedLogPreview}
  <div
    class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
    onclick={(e) => {
      if (e.target === e.currentTarget) selectedLogPreview = null;
    }}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    onkeydown={(e) => {
      if (e.key === 'Escape') selectedLogPreview = null;
    }}
  >
    <div class="bg-card border border-border rounded-xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
      <div class="px-5 py-3.5 border-b border-border flex items-start justify-between gap-3 bg-muted/20">
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border {statusBadgeClasses(selectedLogPreview.status)}">
              {selectedLogPreview.status}
            </span>
            <span class="text-xs font-semibold text-foreground">
              {formatServiceLabel(selectedLogPreview.serviceType)} · {selectedLogPreview.documentNumber || `#${selectedLogPreview.serviceId}`}
            </span>
            <span class="text-[11px] text-muted-foreground capitalize">
              ({selectedLogPreview.triggerEvent.replace(/_/g, ' ')})
            </span>
          </div>
          <h3 class="font-bold text-sm text-foreground break-words">{selectedLogPreview.subject}</h3>
          <div class="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-0.5">
            <span>
              <strong class="text-foreground/80">To:</strong>
              {selectedLogPreview.recipientName ? `${selectedLogPreview.recipientName} ` : ''}
              &lt;{selectedLogPreview.recipientEmail || 'No email on record'}&gt;
            </span>
            {#if selectedLogPreview.applicantNames}
              <span>
                <strong class="text-foreground/80">Applicant(s):</strong> {selectedLogPreview.applicantNames}
              </span>
            {/if}
            <span>
              <strong class="text-foreground/80">{selectedLogPreview.sentAt ? 'Sent' : 'Logged'}:</strong>
              {formatDateTime(selectedLogPreview.sentAt || selectedLogPreview.createdAt)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onclick={() => (selectedLogPreview = null)}
          class="text-muted-foreground hover:text-foreground cursor-pointer shrink-0 p-1 rounded-md hover:bg-muted"
          aria-label="Close preview"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      {#if selectedLogPreview.errorMessage}
        <div class="px-5 py-2.5 bg-destructive/10 border-b border-destructive/20 text-destructive text-xs flex items-start gap-2">
          <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" />
          <span class="break-words">{selectedLogPreview.errorMessage}</span>
        </div>
      {/if}

      <div class="flex-1 min-h-0 overflow-y-auto p-4 bg-muted/20">
        {#if selectedLogPreview.bodyHtml}
          <iframe
            title="Sent email template preview"
            srcdoc={selectedLogPreview.bodyHtml}
            sandbox=""
            class="w-full h-[540px] rounded-lg border border-border bg-[#f4f2fc]"
          ></iframe>
        {:else}
          <div class="rounded-lg border border-border bg-card p-6 text-center space-y-2">
            <MailOpen class="h-8 w-8 mx-auto text-muted-foreground/50" />
            <p class="text-sm font-medium text-foreground">Rendered email template not captured for this earlier record</p>
            <p class="text-xs text-muted-foreground max-w-md mx-auto">
              Logs recorded prior to template capture only store metadata. All newly sent, failed, or validated notification emails include the full HTML template preview here.
            </p>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
