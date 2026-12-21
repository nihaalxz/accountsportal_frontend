import { apiFetch, apiFetchBlob } from '$lib/api/api-client';
import { BACKEND_API_URL } from '$lib/config';

export type EmailFolder = 'inbox' | 'starred' | 'sent' | 'drafts' | 'trash';

export interface CompanyMailDefaults {
	imapHost: string;
	imapPort: number;
	imapUseSsl: boolean;
	smtpHost: string;
	smtpPort: number;
	smtpUseSsl: boolean;
}

export interface ConnectedEmailAccount {
	id: number;
	provider: 'Google' | 'ImapSmtp';
	preset: 'google_oauth' | 'company_mail' | 'gmail_app' | 'custom';
	emailAddress: string;
	displayName?: string | null;
	isDefault: boolean;
}

export interface EmailAccountStatus {
	isConnected: boolean;
	provider?: 'Google' | 'ImapSmtp' | null;
	preset?: 'google_oauth' | 'company_mail' | 'gmail_app' | 'custom' | null;
	emailAddress?: string | null;
	displayName?: string | null;
	googleOAuthConfigured: boolean;
	companyMailDefaults: CompanyMailDefaults;
	activeAccountId?: number | null;
	accounts?: ConnectedEmailAccount[];
}

export interface ConnectImapAccountPayload {
	preset: 'company_mail' | 'gmail_app' | 'custom';
	emailAddress: string;
	password: string;
	displayName?: string;
	imapHost?: string;
	imapPort?: number;
	imapUseSsl?: boolean;
	smtpHost?: string;
	smtpPort?: number;
	smtpUseSsl?: boolean;
}

export interface EmailFoldersCount {
	inboxUnread: number;
	draftsCount: number;
}

export interface EmailMessageSummary {
	id: string;
	threadId?: string | null;
	from: string;
	fromName: string;
	to: string;
	subject: string;
	snippet: string;
	dateUtc: string;
	isRead: boolean;
	isStarred: boolean;
	hasAttachments: boolean;
	folder: string;
}

export interface EmailMessageListResponse {
	items: EmailMessageSummary[];
	page: number;
	pageSize: number;
	totalCount: number;
	hasMore: boolean;
}

export interface EmailAttachment {
	id: string;
	fileName: string;
	contentType: string;
	sizeBytes: number;
}

export interface EmailMessageDetail {
	id: string;
	threadId?: string | null;
	from: string;
	fromName: string;
	to: string;
	cc?: string | null;
	bcc?: string | null;
	subject: string;
	htmlBody?: string | null;
	textBody?: string | null;
	dateUtc: string;
	isRead: boolean;
	isStarred: boolean;
	folder: string;
	messageIdHeader?: string | null;
	attachments: EmailAttachment[];
}

export async function getEmailAccountStatus(accountId?: number | null): Promise<EmailAccountStatus> {
	return apiFetch<EmailAccountStatus>('/api/accounts/email/account', {
		params: accountId ? { accountId } : undefined,
		noCache: true
	});
}

export async function setDefaultEmailAccount(accountId: number): Promise<EmailAccountStatus> {
	return apiFetch<EmailAccountStatus>(`/api/accounts/email/account/${accountId}/default`, {
		method: 'POST'
	});
}

export async function startGoogleEmailOAuth(frontendOrigin: string): Promise<{ authUrl: string }> {
	return apiFetch<{ authUrl: string }>('/api/accounts/email/oauth/google/start', {
		params: { frontendOrigin },
		noCache: true
	});
}

export async function connectImapEmailAccount(payload: ConnectImapAccountPayload): Promise<EmailAccountStatus> {
	return apiFetch<EmailAccountStatus>('/api/accounts/email/account/imap', {
		method: 'POST',
		body: JSON.stringify(payload),
		timeoutMs: 35000
	});
}

export async function disconnectEmailAccount(accountId?: number | null): Promise<void> {
	await apiFetch<void>('/api/accounts/email/account', {
		method: 'DELETE',
		params: accountId ? { accountId } : undefined
	});
}

export async function getEmailFolders(accountId?: number | null): Promise<EmailFoldersCount> {
	return apiFetch<EmailFoldersCount>('/api/accounts/email/folders', {
		params: accountId ? { accountId } : undefined,
		noCache: true,
		timeoutMs: 30000
	});
}

export async function listEmailMessages(params: {
	folder: EmailFolder;
	page?: number;
	pageSize?: number;
	q?: string;
	accountId?: number | null;
}): Promise<EmailMessageListResponse> {
	return apiFetch<EmailMessageListResponse>('/api/accounts/email/messages', {
		params: {
			folder: params.folder,
			page: params.page ?? 1,
			pageSize: params.pageSize ?? 25,
			q: params.q?.trim() || undefined,
			accountId: params.accountId ?? undefined
		},
		noCache: true,
		timeoutMs: 30000
	});
}

export async function getEmailMessage(
	folder: string,
	messageId: string,
	markAsRead = true,
	accountId?: number | null
): Promise<EmailMessageDetail> {
	return apiFetch<EmailMessageDetail>(
		`/api/accounts/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}`,
		{
			params: { markAsRead, accountId: accountId ?? undefined },
			noCache: true,
			timeoutMs: 30000
		}
	);
}

export async function downloadEmailAttachment(
	folder: string,
	messageId: string,
	attachmentId: string,
	fileName: string,
	accountId?: number | null
): Promise<void> {
	const blob = await apiFetchBlob(
		`/api/accounts/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,
		{
			baseUrl: BACKEND_API_URL,
			params: accountId ? { accountId } : undefined
		}
	);
	const blobUrl = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = blobUrl;
	a.download = fileName;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(blobUrl);
}

export async function sendEmailMessage(data: {
	to: string;
	cc?: string;
	bcc?: string;
	subject: string;
	htmlBody?: string;
	textBody?: string;
	inReplyTo?: string | null;
	threadId?: string | null;
	draftIdToDelete?: string | null;
	attachments?: File[];
	accountId?: number | null;
}): Promise<void> {
	const form = new FormData();
	form.append('to', data.to);
	if (data.cc) form.append('cc', data.cc);
	if (data.bcc) form.append('bcc', data.bcc);
	form.append('subject', data.subject);
	if (data.htmlBody) form.append('htmlBody', data.htmlBody);
	if (data.textBody) form.append('textBody', data.textBody);
	if (data.inReplyTo) form.append('inReplyTo', data.inReplyTo);
	if (data.threadId) form.append('threadId', data.threadId);
	if (data.draftIdToDelete) form.append('draftIdToDelete', data.draftIdToDelete);
	for (const file of data.attachments ?? []) {
		form.append('attachments', file);
	}

	await apiFetch('/api/accounts/email/messages/send', {
		method: 'POST',
		body: form,
		params: data.accountId ? { accountId: data.accountId } : undefined,
		timeoutMs: 35000
	});
}

export async function saveEmailDraft(data: {
	draftId?: string | null;
	to?: string;
	cc?: string;
	bcc?: string;
	subject?: string;
	htmlBody?: string;
	textBody?: string;
	attachments?: File[];
	accountId?: number | null;
}): Promise<{ draftId: string }> {
	const form = new FormData();
	if (data.draftId) form.append('draftId', data.draftId);
	if (data.to) form.append('to', data.to);
	if (data.cc) form.append('cc', data.cc);
	if (data.bcc) form.append('bcc', data.bcc);
	if (data.subject) form.append('subject', data.subject);
	if (data.htmlBody) form.append('htmlBody', data.htmlBody);
	if (data.textBody) form.append('textBody', data.textBody);
	for (const file of data.attachments ?? []) {
		form.append('attachments', file);
	}

	return apiFetch<{ draftId: string }>('/api/accounts/email/drafts', {
		method: 'POST',
		body: form,
		params: data.accountId ? { accountId: data.accountId } : undefined,
		timeoutMs: 35000
	});
}

export async function updateEmailFlags(
	folder: string,
	messageId: string,
	flags: { isRead?: boolean; isStarred?: boolean },
	accountId?: number | null
): Promise<void> {
	await apiFetch(
		`/api/accounts/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}/flags`,
		{
			method: 'PATCH',
			body: JSON.stringify(flags),
			params: accountId ? { accountId } : undefined
		}
	);
}

export async function moveEmailToTrash(
	folder: string,
	messageId: string,
	accountId?: number | null
): Promise<void> {
	await apiFetch(
		`/api/accounts/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}/trash`,
		{
			method: 'POST',
			params: accountId ? { accountId } : undefined
		}
	);
}

export async function deleteEmailPermanently(
	folder: string,
	messageId: string,
	accountId?: number | null
): Promise<void> {
	await apiFetch(
		`/api/accounts/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}`,
		{
			method: 'DELETE',
			params: accountId ? { accountId } : undefined
		}
	);
}

export type AiDraftMode =
	| 'draft'
	| 'reply'
	| 'polish'
	| 'shorten'
	| 'grammar'
	| 'translate_ar'
	| 'translate_en';

export interface AiEmailStatus {
	isAvailable: boolean;
	endpoint: string;
	configuredModel: string;
	availableModels: string[];
	error?: string | null;
}

export interface AiDraftEmailPayload {
	mode: AiDraftMode;
	prompt?: string;
	tone?: string;
	language?: string;
	currentSubject?: string;
	currentBody?: string;
	replyContext?: string;
	recipientName?: string;
	senderName?: string;
	model?: string;
}

export interface AiDraftEmailResult {
	subject: string;
	body: string;
	modelUsed: string;
}

export async function getAiEmailStatus(): Promise<AiEmailStatus> {
	return apiFetch<AiEmailStatus>('/api/accounts/email/ai/status', { noCache: true });
}

export async function generateAiEmailDraft(payload: AiDraftEmailPayload): Promise<AiDraftEmailResult> {
	return apiFetch<AiDraftEmailResult>('/api/accounts/email/ai/draft', {
		method: 'POST',
		body: JSON.stringify(payload),
		timeoutMs: 185000
	});
}

export interface NotificationEmailLog {
	id: number;
	notificationId?: string | null;
	serviceType: string;
	serviceId: number;
	documentNumber?: string | null;
	applicantNames?: string | null;
	triggerEvent: string;
	recipientType: string;
	recipientName?: string | null;
	recipientEmail?: string | null;
	subject: string;
	status: 'Pending' | 'Sent' | 'Failed' | 'Skipped' | string;
	errorMessage?: string | null;
	sentAt?: string | null;
	createdAt: string;
	updatedAt: string;
	bodyHtml?: string | null;
}

export interface NotificationEmailLogsResponse {
	items: NotificationEmailLog[];
	totalCount: number;
	page: number;
	pageSize: number;
	totalPages: number;
}

export async function getNotificationEmailLogs(params?: {
	serviceType?: string;
	serviceId?: number;
	documentNumber?: string;
	status?: string;
	search?: string;
	page?: number;
	pageSize?: number;
}): Promise<NotificationEmailLogsResponse> {
	return apiFetch<NotificationEmailLogsResponse>('/api/accounts/email/notification-logs', {
		params: {
			serviceType: params?.serviceType || undefined,
			serviceId: params?.serviceId || undefined,
			documentNumber: params?.documentNumber?.trim() || undefined,
			status: params?.status || undefined,
			search: params?.search?.trim() || undefined,
			page: params?.page ?? 1,
			pageSize: params?.pageSize ?? 25
		},
		noCache: true
	});
}
