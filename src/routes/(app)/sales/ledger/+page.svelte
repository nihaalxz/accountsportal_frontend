<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { onMount, onDestroy } from 'svelte';
	import { apiFetch } from '$lib/api/api-client';
	import { LedgerRealtimeController } from '$lib/realtime/ledger-realtime-controller';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import { DateDisplay } from '$lib/components';
	import { getBahrainPresetRanges, getBahrainDateString, formatDateOnly } from '$lib/formatters/date';
	import { Button } from '$lib/components/ui/button';
	import SearchableSelect from '$lib/components/SearchableSelect.svelte';
	import {
		Printer,
		Download,
		RefreshCw,
		FileText,
		ArrowUpRight,
		ArrowDownLeft,
		Wallet,
		Search,
		User,
		UserCheck,
		Users,
		Briefcase,
		ChevronDown,
		Check,
		X,
		Sparkles,
		ExternalLink,
		Receipt,
		Plus,
		Coins,
		Clock,
		CheckCircle2,
		TrendingUp
	} from 'lucide-svelte';

	// URL query params
	let urlHeadId = $derived($page.url.searchParams.get('headId'));
	let urlType = $derived($page.url.searchParams.get('type'));
	let urlSalesmanId = $derived($page.url.searchParams.get('salesmanId'));

	// Salesman Filter
	let salesmen = $state<any[]>([]);
	let selectedSalesmanId = $state<string>('all');
	let loadingSalesmen = $state(false);

	const salesmanOptions = $derived([
		{ id: 'all', name: 'All Salesmen' },
		...salesmen.map((s) => ({
			id: String(s.id),
			name: s.name
		}))
	]);

	// Category Filter
	let selectedCategory = $state<'all' | 'customer' | 'agent'>('all');

	// Directory list & Selected Account object
	let accountsList = $state<any[]>([]);
	let selectedAccount = $state<any>(null);
	let isDropdownOpen = $state(false);
	let dropdownSearch = $state('');

	// Ledger Entries & Filters
	let ledgerEntries = $state<any[]>([]);
	let openingBalance = $state(0);
	let closingBalance = $derived(() => ledgerEntries.length > 0 ? (ledgerEntries[ledgerEntries.length - 1].runningBalance ?? 0) : openingBalance);
	let loading = $state(false);
	let startDate = $state('');
	let endDate = $state('');
	let activeDatePreset = $state<'all' | 'month' | '30days' | 'year' | 'custom'>('all');
	let searchFilter = $state('');
	let selectedServiceType = $state('all');
	let selectedProcessingStatus = $state('all');
	let selectedDealStatus = $state<'all' | 'open' | 'closed'>('all');

	// Helper for account composite key
	function getAccountKey(acc: any) {
		if (!acc) return '';
		return `${(acc.type || 'customer').toLowerCase()}_${acc.id}`;
	}

	function findMatchingAccount(list: any[], targetId: string, targetType?: string | null) {
		const normalizedType = targetType?.trim().toLowerCase();
		if (normalizedType) {
			return list.find(
				(a) => String(a.id) === String(targetId) && (a.type || 'customer').toLowerCase() === normalizedType
			);
		}
		return (
			list.find((a) => String(a.id) === String(targetId) && (a.type || 'customer').toLowerCase() === 'customer') ??
			list.find((a) => String(a.id) === String(targetId))
		);
	}

	// Load Salesmen List
	async function loadSalesmen() {
		loadingSalesmen = true;
		try {
			const res = await apiFetch<any[]>('api/sales-entries/salesmen');
			salesmen = res || [];
		} catch (err) {
			console.error('Failed to load salesmen list:', err);
		} finally {
			loadingSalesmen = false;
		}
	}

	// Handle Salesman Filter Change
	async function handleSalesmanChange(val: string | number) {
		selectedSalesmanId = String(val);
		await loadDirectory();
		// If currently selected account is not in the filtered accountsList, switch to first account or null
		if (selectedAccount) {
			const stillExists = accountsList.some(
				(a) => String(a.id) === String(selectedAccount.id) && a.type === selectedAccount.type
			);
			if (!stillExists && accountsList.length > 0) {
				selectAccount(accountsList[0]);
			} else if (accountsList.length === 0) {
				selectedAccount = null;
				ledgerEntries = [];
			}
		}
	}

	let directoryLoaded = $state(false);
	let lastHandledUrlKey = '';

	async function resolveUrlAccountSelection(targetId: string | null, targetType: string | null, fallbackToFirst: boolean) {
		const urlKey = `${targetId ?? ''}|${targetType ?? ''}`;
		lastHandledUrlKey = urlKey;

		if (targetId) {
			let match = findMatchingAccount(accountsList, targetId, targetType);
			if (!match) {
				try {
					const typeQuery = targetType ? `?type=${encodeURIComponent(targetType)}` : '';
					const detail = await apiFetch<any>(`api/sales-entries/heads/${encodeURIComponent(targetId)}${typeQuery}`);
					if (detail && detail.id != null) {
						match = detail;
						if (!accountsList.some((a) => getAccountKey(a) === getAccountKey(detail))) {
							accountsList = [detail, ...accountsList];
						}
					}
				} catch (err) {
					console.error('Failed to resolve targeted head from URL:', err);
				}
			}

			if (match) {
				selectAccount(match);
				return;
			}
		}

		if (fallbackToFirst && accountsList.length > 0) {
			selectAccount(accountsList[0]);
		}
	}

	// Load Directory of Customers & Agents (paginates cleanly beyond 500 heads)
	async function loadDirectory(autoSelectFirst: boolean = false) {
		try {
			const typeParam = selectedCategory !== 'all' ? `&type=${selectedCategory}` : '';
			const salesmanParam = selectedSalesmanId !== 'all' ? `&salesmanId=${selectedSalesmanId}` : '';
			const pageSize = 1000;
			let pageNum = 1;
			let collected: any[] = [];
			let totalCount = 0;

			while (true) {
				const res = await apiFetch<any>(
					`api/sales-entries/heads?page=${pageNum}&pageSize=${pageSize}${typeParam}${salesmanParam}`
				);
				const items = Array.isArray(res?.items) ? res.items : [];
				if (pageNum === 1) {
					totalCount = Number(res?.totalCount ?? items.length);
				}
				collected = collected.concat(items);

				if (items.length === 0 || collected.length >= totalCount || items.length < pageSize) {
					break;
				}
				pageNum += 1;
			}

			accountsList = collected;
			directoryLoaded = true;

			// Handle URL pre-selection or auto-selection
			if (autoSelectFirst && urlHeadId) {
				await resolveUrlAccountSelection(urlHeadId, urlType, true);
			}
		} catch (err) {
			console.error('Failed to load accounts directory:', err);
		}
	}

	// Fetch Ledger Statement for a specific Account
	async function fetchLedgerForAccount(acc: any) {
		if (!acc || !acc.id) {
			ledgerEntries = [];
			return;
		}

		loading = true;
		try {
			const accType = acc.type || 'customer';
			const accId = acc.id;

			// 1. Fetch detailed account profile
			try {
				const detail = await apiFetch<any>(`api/sales-entries/heads/${accId}?type=${accType}`);
				if (detail) {
					selectedAccount = detail;
				}
			} catch (e) {
				// Retain current selectedAccount if profile endpoint fails
			}

			// 2. Fetch all statement entries (paginate cleanly so heads > 1,000 rows never truncate)
			const ledgerPageSize = 1000;
			let ledgerPage = 1;
			let collectedItems: any[] = [];
			let totalLedgerCount = 0;

			while (true) {
				const res = await apiFetch<any>(
					`api/sales-entries/customer-ledger?headId=${accId}&type=${accType}&page=${ledgerPage}&pageSize=${ledgerPageSize}`
				);
				const pageItems = Array.isArray(res?.items) ? res.items : [];
				if (ledgerPage === 1) {
					totalLedgerCount = Number(res?.totalCount ?? pageItems.length);
				}
				collectedItems = collectedItems.concat(pageItems);

				if (pageItems.length === 0 || collectedItems.length >= totalLedgerCount || pageItems.length < ledgerPageSize) {
					break;
				}
				ledgerPage += 1;
			}

			if (collectedItems.length > 0) {
				const allItems: any[] = collectedItems.slice().sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

				// Calculate opening balance prior to startDate using wallet convention (Credit increases, Debit decreases)
				let opBal = 0;
				if (startDate) {
					const prior = allItems.filter((e: any) => e.createdAt < startDate);
					opBal = prior.reduce((sum: number, e: any) => sum + (Number(e.credit) || 0) - (Number(e.debit) || 0), 0);
				}
				openingBalance = opBal;

				let periodItems = allItems;
				if (startDate) {
					periodItems = periodItems.filter((e: any) => e.createdAt >= startDate);
				}
				if (endDate) {
					periodItems = periodItems.filter((e: any) => e.createdAt <= endDate + 'T23:59:59');
				}

				// Compute running balance chronologically: runningBal += (credit - debit)
				let runningBal = openingBalance;
				ledgerEntries = periodItems.map((item: any) => {
					runningBal += (Number(item.credit) || 0) - (Number(item.debit) || 0);
					return {
						...item,
						runningBalance: runningBal
					};
				});
			} else {
				openingBalance = 0;
				ledgerEntries = [];
			}
		} catch (err) {
			console.error('Failed to load account ledger:', err);
			ledgerEntries = [];
		} finally {
			loading = false;
		}
	}

	// Realtime Controller setup
	let realtimeController: LedgerRealtimeController | null = null;

	// Explicit account selection handler
	function selectAccount(acc: any) {
		selectedAccount = acc;
		isDropdownOpen = false;
		dropdownSearch = '';
		fetchLedgerForAccount(acc);
		realtimeController?.syncSubscription();
	}

	// Category filter handler
	async function setCategoryFilter(cat: 'all' | 'customer' | 'agent') {
		selectedCategory = cat;
		await loadDirectory();
		// Clear selection if current selected account is no longer in filtered list
		if (selectedAccount) {
			const stillExists = accountsList.some(
				(a) => String(a.id) === String(selectedAccount.id) && a.type === selectedAccount.type
			);
			if (!stillExists && accountsList.length > 0) {
				selectAccount(accountsList[0]);
			} else if (accountsList.length === 0) {
				selectedAccount = null;
				ledgerEntries = [];
			}
		}
	}

	onMount(async () => {
		if (urlSalesmanId) {
			selectedSalesmanId = urlSalesmanId;
		}
		await Promise.all([
			loadSalesmen(),
			loadDirectory(true)
		]);
		realtimeController = new LedgerRealtimeController({
			getHeadId: () => selectedAccount?.id,
			onLedgerChanged: () => {
				if (selectedAccount) {
					fetchLedgerForAccount(selectedAccount);
				}
			}
		});
		await realtimeController.mount();
	});

	onDestroy(() => {
		realtimeController?.unmount();
	});

	$effect(() => {
		if (!directoryLoaded || !urlHeadId) return;
		const urlKey = `${urlHeadId}|${urlType ?? ''}`;
		if (urlKey !== lastHandledUrlKey) {
			resolveUrlAccountSelection(urlHeadId, urlType, false);
		}
	});

	// Filtered combobox items based on search query
	let filteredAccounts = $derived(() => {
		if (!dropdownSearch.trim()) return accountsList;
		const q = dropdownSearch.trim().toLowerCase();
		return accountsList.filter(
			(a) =>
				(a.firstName && a.firstName.toLowerCase().includes(q)) ||
				(a.lastName && a.lastName.toLowerCase().includes(q)) ||
				(a.email && a.email.toLowerCase().includes(q)) ||
				(a.mobileNo && a.mobileNo.includes(q)) ||
				(a.salesmanName && a.salesmanName.toLowerCase().includes(q)) ||
				String(a.id).includes(q)
		);
	});

	function normalizeProcessingStatus(status: string | null | undefined): string {
		return (status || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
	}

	function normalizeLedgerServiceCategory(type: string | null | undefined): string {
		const t = (type || '').trim().toLowerCase();
		if (t === 'visa' || t === 'visas' || t === 'visa_application' || t === 'visa_application_payable_adjustment') return 'visa';
		if (t === 'flight' || t === 'flights' || t === 'flight_booking') return 'flight';
		if (t === 'hotel' || t === 'hotels' || t === 'hotel_booking') return 'hotel';
		if (t === 'vfs' || t === 'vfs_appointment') return 'vfs';
		if (t === 'holiday' || t === 'holidays' || t === 'holiday_package') return 'holiday';
		if (t === 'transport' || t === 'transportation') return 'transport';
		if (t === 'other' || t === 'otherservice' || t === 'other_service' || t === 'other-services' || t === 'otherservices') return 'other';
		if (t === 'receipt' || t === 'receipts' || t === 'deposit' || t === 'wallet_deposit' || t === 'credit_settlement' || t === 'accounts_receipt' || t === 'accounts-receipt' || t === 'client_receipt' || t === 'general_receipt' || t === 'payment') return 'receipt';
		if (t === 'discount' || t === 'head_discount') return 'discount';
		return 'other_ledger';
	}

	const SERVICE_TYPE_FILTER_OPTIONS = [
		{ value: 'all', label: 'All Entry Types' },
		{ value: 'visa', label: 'Visa' },
		{ value: 'flight', label: 'Flight' },
		{ value: 'hotel', label: 'Hotel' },
		{ value: 'vfs', label: 'VFS' },
		{ value: 'holiday', label: 'Holiday' },
		{ value: 'transport', label: 'Transportation' },
		{ value: 'other', label: 'Other Services' },
		{ value: 'receipt', label: 'Receipts & Deposits' },
		{ value: 'discount', label: 'Discounts' },
		{ value: 'other_ledger', label: 'Returns / Journals / Adj.' }
	];

	const BASE_PROCESSING_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
		{ value: 'printed', label: 'Printed' },
		{ value: 'approved', label: 'Approved' },
		{ value: 'operator work complete', label: 'Operator Work Complete' },
		{ value: 'govt portal processing', label: 'Govt Portal Processing' },
		{ value: 'under review', label: 'Under Review' },
		{ value: 'pending', label: 'Pending' },
		{ value: 'completed', label: 'Completed' },
		{ value: 'confirmed', label: 'Confirmed' },
		{ value: 'success', label: 'Success' },
		{ value: 'document update requested', label: 'Document Update Requested' },
		{ value: 'reject pending', label: 'Reject Pending' },
		{ value: 'rejected', label: 'Rejected' },
		{ value: 'deal cancelled', label: 'Deal Cancelled' },
		{ value: 'cancelled', label: 'Cancelled' }
	];

	const processingStatusOptions = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const entry of ledgerEntries) {
			if (selectedServiceType !== 'all' && normalizeLedgerServiceCategory(entry.type) !== selectedServiceType) {
				continue;
			}
			const norm = normalizeProcessingStatus(entry.processingStatus);
			if (!norm) continue;
			counts.set(norm, (counts.get(norm) || 0) + 1);
		}

		const seen = new Set<string>();
		const options: Array<{ value: string; label: string }> = [{ value: 'all', label: 'All Processing Statuses' }];

		for (const base of BASE_PROCESSING_STATUS_OPTIONS) {
			seen.add(base.value);
			const cnt = counts.get(base.value);
			options.push({
				value: base.value,
				label: cnt ? `${base.label} (${cnt})` : base.label
			});
		}

		for (const [norm, cnt] of counts.entries()) {
			if (seen.has(norm)) continue;
			const label = norm.replace(/\b\w/g, (c) => c.toUpperCase());
			options.push({ value: norm, label: `${label} (${cnt})` });
		}

		return options;
	});

	const PROCESSING_STATUS_TONES = {
		emerald:
			'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
		indigo:
			'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
		sky: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
		amber:
			'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
		rose: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
		purple:
			'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
		neutral: 'bg-muted text-muted-foreground border-border'
	} as const;

	type ProcessingStatusTone = keyof typeof PROCESSING_STATUS_TONES;

	const PROCESSING_STATUS_GROUPS: Array<[ProcessingStatusTone, string[]]> = [
		['indigo', ['printed']],
		['emerald', ['paid', 'approved', 'completed', 'success', 'active', 'confirmed', 'issued', 'verified', 'delivered', 'closed', 'deal closed']],
		['sky', ['processing', 'in progress', 'submitted', 'under review', 'documents resubmitted', 'operator work complete', 'govt portal processing']],
		['amber', ['pending', 'partial', 'draft', 'awaiting', 'on hold', 'reject pending', 'document update requested', 'documents required']],
		['rose', ['cancelled', 'canceled', 'deal cancelled', 'failed', 'rejected', 'declined', 'overdue']],
		['purple', ['refunded', 'returned']]
	];

	function getProcessingStatusBadge(status: string | null | undefined): { label: string; className: string } | null {
		const raw = (status || '').trim();
		if (!raw) return null;
		const normalized = normalizeProcessingStatus(raw);
		const tone: ProcessingStatusTone =
			PROCESSING_STATUS_GROUPS.find(([, statuses]) => statuses.includes(normalized))?.[0] ?? 'neutral';
		const label = raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
		return { label, className: PROCESSING_STATUS_TONES[tone] };
	}

	const dealStatusCounts = $derived.by(() => {
		let openCount = 0;
		let closedCount = 0;
		let openAmount = 0;
		let closedAmount = 0;
		for (const entry of ledgerEntries) {
			if (selectedServiceType !== 'all' && normalizeLedgerServiceCategory(entry.type) !== selectedServiceType) {
				continue;
			}
			if (selectedProcessingStatus !== 'all' && normalizeProcessingStatus(entry.processingStatus) !== selectedProcessingStatus) {
				continue;
			}
			const isAdjustmentRow = (entry.type || '').trim().toLowerCase() === 'visa_application_payable_adjustment';
			if (entry.isDealClosed === true) {
				if (!isAdjustmentRow) closedCount += 1;
				closedAmount += Number(entry.debit) || 0;
			} else if (entry.isDealClosed === false) {
				if (!isAdjustmentRow) openCount += 1;
				openAmount += Number(entry.debit) || 0;
			}
		}
		return { openCount, closedCount, openAmount, closedAmount };
	});

	const hasActiveRowFilters = $derived(
		selectedServiceType !== 'all' ||
			selectedProcessingStatus !== 'all' ||
			selectedDealStatus !== 'all' ||
			searchFilter.trim() !== ''
	);

	function clearRowFilters() {
		selectedServiceType = 'all';
		selectedProcessingStatus = 'all';
		selectedDealStatus = 'all';
		searchFilter = '';
	}

	// Filtered ledger entries based on service type, processing status, deal status, and search input
	let filteredLedgerEntries = $derived(() => {
		let list = ledgerEntries;
		if (selectedServiceType !== 'all') {
			list = list.filter((e) => normalizeLedgerServiceCategory(e.type) === selectedServiceType);
		}
		if (selectedProcessingStatus !== 'all') {
			list = list.filter((e) => normalizeProcessingStatus(e.processingStatus) === selectedProcessingStatus);
		}
		if (selectedDealStatus === 'open') {
			list = list.filter((e) => e.isDealClosed === false);
		} else if (selectedDealStatus === 'closed') {
			list = list.filter((e) => e.isDealClosed === true);
		}
		if (searchFilter.trim()) {
			const term = searchFilter.trim().toLowerCase();
			list = list.filter((e) => {
				const dealLabel = e.isDealClosed === true ? 'closed deal' : e.isDealClosed === false ? 'open deal' : '';
				return (
					(e.type && e.type.toLowerCase().includes(term)) ||
					(e.description && e.description.toLowerCase().includes(term)) ||
					(e.processingStatus && e.processingStatus.toLowerCase().includes(term)) ||
					(dealLabel && dealLabel.includes(term))
				);
			});
		}
		return list;
	});

	let filteredDebitsTotal = $derived(() =>
		filteredLedgerEntries().reduce((sum, e) => sum + (Number(e.debit) || 0), 0)
	);
	let filteredCreditsTotal = $derived(() =>
		filteredLedgerEntries().reduce((sum, e) => sum + (Number(e.credit) || 0), 0)
	);
	let filteredSupplierCostTotal = $derived(() =>
		filteredLedgerEntries().reduce((sum, e) => sum + (Number(e.approvedSupplierCost) || 0), 0)
	);

	// Compute summary values
	let totalDebits = $derived(() => ledgerEntries.reduce((sum, e) => sum + (Number(e.debit) || 0), 0));
	let totalCredits = $derived(() => ledgerEntries.reduce((sum, e) => sum + (Number(e.credit) || 0), 0));
	let totalSupplierCostPaid = $derived(() =>
		ledgerEntries.reduce((sum, e) => sum + (Number(e.approvedSupplierCost) || 0), 0)
	);
	let depositsLessSupplierCost = $derived(() => totalCredits() - totalSupplierCostPaid());
	let netOutstanding = $derived(() => totalCredits() - totalDebits());

	// Date preset handler
	function applyDatePreset(preset: 'all' | 'month' | '30days' | 'year') {
		activeDatePreset = preset;
		if (preset === 'all') {
			startDate = '';
			endDate = '';
		} else if (preset === 'month') {
			const ranges = getBahrainPresetRanges();
			startDate = ranges.thisMonth.startDate;
			endDate = ranges.thisMonth.endDate;
		} else if (preset === '30days') {
			const today = getBahrainDateString();
			const now = new Date();
			const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
			startDate = getBahrainDateString(past30);
			endDate = today;
		} else if (preset === 'year') {
			const today = getBahrainDateString();
			const year = today.split('-')[0];
			startDate = `${year}-01-01`;
			endDate = today;
		}
		if (selectedAccount) {
			fetchLedgerForAccount(selectedAccount);
		}
	}

	import { exportToCSV as downloadCSV } from '$lib/utils/csv-exporter';
	import { toast } from '$lib/stores/toast';

	function exportToCSV() {
		if (!selectedAccount) return;
		const headers = [
			'Date',
			'Type',
			'Reference',
			'Process Status',
			'Deal Status',
			'Supplier Cost',
			'Debit',
			'Credit',
			'Balance'
		];
		const rows: any[][] = [];
		const entries = filteredLedgerEntries();

		// Opening row
		rows.push([
			startDate || 'Inception',
			'OPENING',
			'OPENING BALANCE - Balance Brought Forward',
			'-',
			'-',
			'-',
			'-',
			'-',
			openingBalance > 0 ? `+${openingBalance.toFixed(3)}` : openingBalance.toFixed(3)
		]);

		// Chronological entries
		for (const row of entries) {
			const processLabel = getProcessingStatusBadge(row.processingStatus)?.label ?? '';
			const dealLabel =
				row.isDealClosed === true ? 'Closed Deal' : row.isDealClosed === false ? 'Open Deal' : '';
			const supplierCost =
				row.approvedSupplierCost !== null && row.approvedSupplierCost !== undefined
					? Number(row.approvedSupplierCost).toFixed(3)
					: '';

			rows.push([
				row.createdAt ? formatDateOnly(row.createdAt) : '',
				row.type || '',
				row.description || '',
				processLabel,
				dealLabel,
				supplierCost,
				row.debit > 0 ? Number(row.debit).toFixed(3) : '-',
				row.credit > 0 ? Number(row.credit).toFixed(3) : '-',
				row.runningBalance > 0 ? `+${Number(row.runningBalance).toFixed(3)}` : Number(row.runningBalance).toFixed(3)
			]);
		}

		// Closing row
		rows.push([
			endDate || 'Current',
			'TOTALS',
			'Statement Closing Balance',
			'-',
			'-',
			filteredSupplierCostTotal().toFixed(3),
			filteredDebitsTotal().toFixed(3),
			filteredCreditsTotal().toFixed(3),
			closingBalance() > 0 ? `+${closingBalance().toFixed(3)}` : closingBalance().toFixed(3)
		]);

		downloadCSV(`ledger_${selectedAccount.firstName}_${selectedAccount.lastName}_${getBahrainDateString()}.csv`, headers, rows);
		toast.success('CSV exported successfully.');
	}

	import { previewDocument } from '$lib/utils/preview-document';

	function handlePrint() {
		if (!selectedAccount) return;
		const params: Record<string, any> = {
			headId: selectedAccount.id,
			type: selectedAccount.type,
			startDate,
			endDate
		};
		if (selectedServiceType !== 'all') params.serviceType = selectedServiceType;
		if (selectedProcessingStatus !== 'all') params.processingStatus = selectedProcessingStatus;
		if (selectedDealStatus !== 'all') params.dealStatus = selectedDealStatus;
		if (searchFilter.trim()) params.search = searchFilter.trim();
		previewDocument('report', 'sales-ledger', params);
		toast.info('Generating print document...');
	}

	function getInitials(firstName?: string, lastName?: string) {
		const f = (firstName || '').charAt(0).toUpperCase();
		const l = (lastName || '').charAt(0).toUpperCase();
		return (f + l) || 'AC';
	}
	function getBookingDetailUrl(row: any) {
		if (!row) return null;

		let targetId: string | null = null;

		// 1. Prioritize serviceId (numeric booking or receipt primary key)
		if (row.serviceId != null && String(row.serviceId).trim() !== '' && String(row.serviceId) !== '0') {
			targetId = String(row.serviceId);
		}

		// 2. Fallback to Document Code / ID from description (e.g. "#TXSVISA750799", "#TXSFLT788386", "#TXSRCPT10023", "#15")
		if (!targetId && row.description) {
			const match = row.description.match(/#([A-Za-z0-9_-]+)/) || row.description.match(/\b(TXS[A-Za-z0-9_-]+)\b/i);
			if (match && match[1]) {
				targetId = match[1];
			}
		}

		// 3. Fallback to row.id if this is a direct booking/receipt row
		if (!targetId && row.id != null) {
			targetId = String(row.id);
		}

		const type = (row.type || '').toLowerCase();
		const desc = (row.description || '').toLowerCase();

		// Check receipts/deposits FIRST so that receipts describing a service (e.g. "Receipt #TXSRCPT10023: visa (cash)") do not mistakenly route to the visa page
		const isReceiptOrDeposit =
			type === 'receipt' ||
			type === 'receipts' ||
			type === 'deposit' ||
			type === 'wallet_deposit' ||
			type === 'credit_settlement' ||
			type === 'accounts_receipt' ||
			type === 'accounts-receipt' ||
			type === 'client_receipt' ||
			type === 'general_receipt' ||
			type === 'payment' ||
			desc.startsWith('receipt') ||
			desc.includes('receipt #') ||
			desc.includes('wallet deposit') ||
			desc.includes('payment received') ||
			desc.includes('payment approved for receipt') ||
			desc.includes('cash payment approved for receipt') ||
			desc.includes('txsrcpt') ||
			desc.includes('txs-arcpt') ||
			desc.includes('arcpt-');

		if (isReceiptOrDeposit) {
			if (targetId) {
				return `/sales/receipts/${targetId}`;
			}
			return `/sales/receipts`;
		}

		if (!targetId) return null;

		if (type === 'flight' || type === 'flights' || type === 'flight_booking' || (!isReceiptOrDeposit && desc.includes('flight'))) {
			return `/sales/bookings/flights/${targetId}`;
		}
		if (type === 'hotel' || type === 'hotels' || type === 'hotel_booking' || (!isReceiptOrDeposit && desc.includes('hotel'))) {
			return `/sales/bookings/hotels/${targetId}`;
		}
		if (type === 'visa' || type === 'visas' || type === 'visa_application' || (!isReceiptOrDeposit && desc.includes('visa'))) {
			return `/sales/bookings/visa/${targetId}`;
		}
		if (type === 'vfs' || type === 'vfs_appointment' || (!isReceiptOrDeposit && desc.includes('vfs'))) {
			return `/sales/bookings/vfs/${targetId}`;
		}
		if (type === 'holiday' || type === 'holidays' || type === 'holiday_package' || (!isReceiptOrDeposit && desc.includes('holiday'))) {
			return `/sales/bookings/holiday/${targetId}`;
		}
		if (type === 'transport' || type === 'transportation' || (!isReceiptOrDeposit && desc.includes('transport'))) {
			return `/sales/bookings/transportation/${targetId}`;
		}
		if (type === 'other' || type === 'otherservice' || type === 'other-services' || type === 'otherservices' || type === 'other_service' || (!isReceiptOrDeposit && desc.includes('other service'))) {
			return `/sales/bookings/other-services/${targetId}`;
		}

		return null;
	}
</script>

<svelte:head>
	<title>Customer & Agent Ledger Explorer — Accounts Portal</title>
</svelte:head>

<div class="space-y-6 print:space-y-0 print:p-0">
	<!-- Printable Report Header (Print Mode Only) -->
	<div class="hidden print:block mb-6 text-center border-b pb-4">
		<h1 class="text-xl font-bold uppercase tracking-wider text-black">TEXAS TRAVEL ACCOUNTS PORTAL</h1>
		<p class="text-xs text-gray-600">Customer & Agent Official Account Statement</p>
		{#if selectedAccount}
			<div class="mt-4 flex justify-between text-left text-xs border-t pt-3 font-mono">
				<div>
					<p><strong>Account Name:</strong> {selectedAccount.firstName} {selectedAccount.lastName}</p>
					<p><strong>Account Type:</strong> {selectedAccount.type === 'agent' ? 'Agent Account' : 'Customer Head'}</p>
					<p><strong>Contact:</strong> {selectedAccount.email || selectedAccount.mobileNo || 'N/A'}</p>
				</div>
				<div class="text-right">
					<p><strong>Generated Date:</strong> {new Date().toLocaleDateString()}</p>
					<p><strong>Statement Range:</strong> {startDate || 'Start'} to {endDate || 'Present'}</p>
					<p><strong>Wallet Balance:</strong> BHD {selectedAccount.wallet ?? selectedAccount.balance ?? 0}</p>
				</div>
			</div>
		{/if}
	</div>

	<!-- Page Header Bar -->
	<div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 print:hidden">
		<div class="flex flex-col gap-1 min-w-0 max-w-md 2xl:max-w-xl">
			<h1 class="text-xl font-bold text-foreground font-sans flex items-center gap-2">
				<FileText class="h-5.5 w-5.5 text-primary shrink-0" />
				<span>Customer & Agent Ledger Explorer</span>
			</h1>
			<p class="text-xs text-muted-foreground">
				Interactive account statement analyzer with chronological debits, credits, and running balances.
			</p>
		</div>

		<!-- Action Toolbar -->
		<div class="flex items-center gap-1.5 sm:gap-2 flex-wrap xl:flex-nowrap shrink-0 xl:justify-end">
			{#if selectedAccount}
				<Button
					variant="default"
					class="h-8.5 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs whitespace-nowrap shrink-0"
					onclick={() => window.open(`/sales/receipts/new-client?clientType=${selectedAccount.type || 'customer'}&headId=${selectedAccount.id}&agentId=${selectedAccount.id}&salesmanId=${selectedAccount.salesmanId || ''}`, '_blank')}
					title="Record receipt and credit wallet for this client (opens in new tab)"
				>
					<Wallet class="h-3.5 w-3.5" />
					<span>Deposit Client Receipt</span>
				</Button>
				<Button
					variant="outline"
					class="h-8.5 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs font-semibold hover:bg-muted whitespace-nowrap shrink-0"
					onclick={() => window.open('/sales/receipts/new', '_blank')}
					title="Record general money receipt into cash drawer or bank (opens in new tab)"
				>
					<Receipt class="h-3.5 w-3.5 text-muted-foreground" />
					<span>General Receipt</span>
				</Button>
			{/if}
			<Button
				variant="outline"
				class="h-8.5 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs font-semibold hover:bg-muted whitespace-nowrap shrink-0"
				onclick={exportToCSV}
				disabled={!selectedAccount || ledgerEntries.length === 0}
			>
				<Download class="h-3.5 w-3.5" />
				<span>CSV Export</span>
			</Button>
			<Button
				variant="outline"
				class="h-8.5 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs font-semibold hover:bg-muted whitespace-nowrap shrink-0"
				onclick={handlePrint}
				disabled={!selectedAccount}
			>
				<Printer class="h-3.5 w-3.5" />
				<span>Print</span>
			</Button>
			<Button
				variant="outline"
				class="h-8.5 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs font-semibold hover:bg-muted whitespace-nowrap shrink-0"
				onclick={() => selectedAccount && fetchLedgerForAccount(selectedAccount)}
				disabled={!selectedAccount}
			>
				<RefreshCw class="h-3.5 w-3.5" />
				<span>Reload</span>
			</Button>
		</div>
	</div>

	<!-- Control Panel Card: Category Filter & Account Search Combobox -->
	<div class="bg-card border border-border rounded-2xl p-5 space-y-4 print:hidden shadow-xs">
		<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
			<!-- Salesman Filter Dropdown -->
			<div class="md:col-span-1 lg:col-span-3 space-y-1.5">
				<label for="salesman-filter" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider flex items-center gap-1">
					<Briefcase class="h-3 w-3 text-primary" />
					<span>Filter by Salesman</span>
				</label>
				<SearchableSelect
					id="salesman-filter"
					options={salesmanOptions}
					value={selectedSalesmanId}
					onchange={handleSalesmanChange}
					placeholder="All Salesmen"
					searchPlaceholder="Search salesmen..."
				/>
			</div>

			<!-- Category Filter Pills -->
			<div class="md:col-span-1 lg:col-span-3 space-y-1.5">
				<span class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider flex items-center gap-1">
					<Users class="h-3 w-3 text-primary" />
					<span>Account Category</span>
				</span>
				<div class="flex bg-muted/40 p-1 rounded-xl border border-border gap-1 h-9.5 items-center">
					<button
						type="button"
						onclick={() => setCategoryFilter('all')}
						class={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${selectedCategory === 'all' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
					>
						All
					</button>
					<button
						type="button"
						onclick={() => setCategoryFilter('customer')}
						class={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${selectedCategory === 'customer' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
					>
						<User class="h-3 w-3" />
						<span>Customers</span>
					</button>
					<button
						type="button"
						onclick={() => setCategoryFilter('agent')}
						class={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${selectedCategory === 'agent' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
					>
						<UserCheck class="h-3 w-3 text-amber-500" />
						<span>Agents</span>
					</button>
				</div>
			</div>

			<!-- Searchable Combobox Account Selector -->
			<div class="md:col-span-2 lg:col-span-6 space-y-1.5 relative">
				<div class="flex items-center justify-between">
					<label for="combobox-trigger" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
						Select Account ({accountsList.length} available)
					</label>
					{#if selectedSalesmanId !== 'all'}
						<span class="text-[10px] text-primary font-medium flex items-center gap-1">
							Filtered by: {salesmanOptions.find(o => o.id === selectedSalesmanId)?.name || 'Salesman'}
						</span>
					{/if}
				</div>
				
				<div class="relative">
					<button
						id="combobox-trigger"
						type="button"
						onclick={() => (isDropdownOpen = !isDropdownOpen)}
						class="w-full text-xs h-9.5 px-3 border border-border rounded-xl bg-background text-foreground flex items-center justify-between text-left focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-xs"
					>
						{#if selectedAccount}
							<div class="flex items-center gap-2 truncate">
								<span class={`px-1.5 py-0.5 text-[9px] font-bold uppercase rounded ${selectedAccount.type === 'agent' ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-blue-500/10 text-blue-600 border border-blue-500/20'}`}>
									{selectedAccount.type === 'agent' ? 'AGENT' : 'CUSTOMER'}
								</span>
								<span class="font-bold">{selectedAccount.firstName} {selectedAccount.lastName}</span>
								{#if selectedAccount.salesmanName}
									<span class="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
										{selectedAccount.salesmanName}
									</span>
								{/if}
								<span class="text-muted-foreground text-[11px]">({selectedAccount.email || selectedAccount.mobileNo || 'No contact'})</span>
							</div>
						{:else}
							<span class="text-muted-foreground">Search and select Customer Head or Agent Account...</span>
						{/if}
						<ChevronDown class="h-4 w-4 text-muted-foreground shrink-0" />
					</button>

					<!-- Combobox Menu Overlay -->
					{#if isDropdownOpen}
						<button 
							type="button"
							tabindex="-1"
							class="fixed inset-0 z-40 bg-transparent cursor-default" 
							onclick={() => (isDropdownOpen = false)}
							aria-label="Close dropdown backdrop"
						></button>

						<div class="absolute left-0 right-0 top-full mt-1.5 bg-card border border-border rounded-2xl shadow-xl z-50 overflow-hidden max-h-80 flex flex-col animate-in fade-in-50 zoom-in-95">
							<!-- Search Header -->
							<div class="p-2.5 border-b border-border bg-muted/20 relative">
								<Search class="absolute left-5 top-4.5 h-3.5 w-3.5 text-muted-foreground" />
								<input
									type="text"
									placeholder="Search by name, email, phone number..."
									bind:value={dropdownSearch}
									class="w-full text-xs pl-8 pr-8 py-2 border border-border rounded-xl bg-background text-foreground focus:outline-none"
								/>
								{#if dropdownSearch}
									<button 
										type="button"
										onclick={() => (dropdownSearch = '')} 
										class="absolute right-5 top-4.5 text-muted-foreground hover:text-foreground"
									>
										<X class="h-3.5 w-3.5" />
									</button>
								{/if}
							</div>

							<!-- Scrollable Options List -->
							<div class="overflow-y-auto divide-y divide-border/40 p-1">
								{#if filteredAccounts().length > 0}
									{#each filteredAccounts() as item (getAccountKey(item))}
										<button
											type="button"
											onclick={() => selectAccount(item)}
											class={`w-full text-left p-2.5 rounded-xl hover:bg-muted/60 transition-colors flex items-center justify-between gap-3 cursor-pointer ${selectedAccount && getAccountKey(item) === getAccountKey(selectedAccount) ? 'bg-primary/10 text-primary font-semibold' : 'text-foreground'}`}
										>
											<div class="flex items-center gap-2.5 truncate">
												<div class={`w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold ${item.type === 'agent' ? 'bg-amber-500/10 text-amber-600' : 'bg-blue-500/10 text-blue-600'}`}>
													{getInitials(item.firstName, item.lastName)}
												</div>
												<div class="truncate">
													<div class="flex items-center gap-1.5 flex-wrap">
														<span class="text-xs font-bold">{item.firstName} {item.lastName}</span>
														<span class={`px-1.5 py-0.2 text-[8px] font-bold uppercase rounded ${item.type === 'agent' ? 'bg-amber-500/10 text-amber-600' : 'bg-blue-500/10 text-blue-600'}`}>
															{item.type === 'agent' ? 'AGENT' : 'CUSTOMER'}
														</span>
														{#if item.salesmanName}
															<span class="px-1.5 py-0.2 text-[8px] font-bold uppercase rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
																{item.salesmanName}
															</span>
														{/if}
													</div>
													<p class="text-[10px] text-muted-foreground truncate">{item.email || item.mobileNo || 'No contact'}</p>
												</div>
											</div>
											<div class="text-right shrink-0">
												<span class="text-[10px] font-mono block text-muted-foreground">Wallet</span>
												<span class="text-xs font-bold font-mono">BHD {item.wallet ?? item.balance ?? 0}</span>
											</div>
										</button>
									{/each}
								{:else}
									<div class="p-6 text-center text-xs text-muted-foreground">
										No customer heads or agent accounts match your search.
									</div>
								{/if}
							</div>
						</div>
					{/if}
				</div>
			</div>
		</div>

		<!-- Date Range Filters & Quick Presets -->
		<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end pt-3 border-t border-border/60">
			<div class="md:col-span-1 lg:col-span-3 space-y-1.5">
				<label for="start-date" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Statement From</label>
				<input
					id="start-date"
					type="date"
					bind:value={startDate}
					onchange={() => {
						activeDatePreset = !startDate && !endDate ? 'all' : 'custom';
						if (selectedAccount) fetchLedgerForAccount(selectedAccount);
					}}
					class="w-full h-9.5 text-xs px-3 border border-border rounded-xl bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-xs"
				/>
			</div>

			<div class="md:col-span-1 lg:col-span-3 space-y-1.5">
				<label for="end-date" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Statement To</label>
				<input
					id="end-date"
					type="date"
					bind:value={endDate}
					onchange={() => {
						activeDatePreset = !startDate && !endDate ? 'all' : 'custom';
						if (selectedAccount) fetchLedgerForAccount(selectedAccount);
					}}
					class="w-full h-9.5 text-xs px-3 border border-border rounded-xl bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-xs"
				/>
			</div>

			<div class="md:col-span-2 lg:col-span-6 space-y-1.5">
				<span class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Quick Date Presets</span>
				<div class="grid grid-cols-2 sm:flex sm:items-center bg-muted/40 p-1 rounded-xl border border-border gap-1 sm:h-9.5">
					{#each [
						{ id: 'all', label: 'All Time' },
						{ id: 'month', label: 'This Month' },
						{ id: '30days', label: 'Last 30 Days' },
						{ id: 'year', label: 'This Year' }
					] as preset (preset.id)}
						<button
							type="button"
							onclick={() => applyDatePreset(preset.id as 'all' | 'month' | '30days' | 'year')}
							class={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap text-center ${
								activeDatePreset === preset.id
									? 'bg-background text-foreground shadow-xs'
									: 'text-muted-foreground hover:text-foreground'
							}`}
						>
							{preset.label}
						</button>
					{/each}
				</div>
			</div>
		</div>

		<!-- Service Type, Processing Status & Deal Status Filters -->
		<div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end pt-3 border-t border-border/60">
			<div class="space-y-1.5">
				<label for="service-type-filter" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Service / Entry Type</label>
				<select
					id="service-type-filter"
					bind:value={selectedServiceType}
					class="w-full h-9.5 text-xs px-3 border border-border rounded-xl bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-xs"
				>
					{#each SERVICE_TYPE_FILTER_OPTIONS as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>

			<div class="space-y-1.5">
				<label for="processing-status-filter" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Processing Status</label>
				<select
					id="processing-status-filter"
					bind:value={selectedProcessingStatus}
					class="w-full h-9.5 text-xs px-3 border border-border rounded-xl bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-xs"
				>
					{#each processingStatusOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>

			<div class="space-y-1.5">
				<label for="deal-status-filter" class="block text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Deal Status</label>
				<select
					id="deal-status-filter"
					bind:value={selectedDealStatus}
					class="w-full h-9.5 text-xs px-3 border border-border rounded-xl bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-xs"
				>
					<option value="all">All Deal Statuses</option>
					<option value="open">
						Open Deal{dealStatusCounts.openCount ? ` (${dealStatusCounts.openCount})` : ''}
					</option>
					<option value="closed">
						Closed Deal{dealStatusCounts.closedCount ? ` (${dealStatusCounts.closedCount})` : ''}
					</option>
				</select>
			</div>
		</div>
	</div>

	<!-- Ledger Statement Output Section -->
	{#if selectedAccount}
		{#if loading}
			<div class="bg-card border border-border rounded-2xl p-12 h-80 flex flex-col items-center justify-center animate-pulse print:hidden">
				<RefreshCw class="h-8 w-8 text-primary animate-spin mb-3" />
				<p class="text-xs font-semibold text-muted-foreground">Loading account statement & calculating running balances...</p>
			</div>
		{:else}
			<!-- Selected Account Banner -->
			<div class="bg-card border border-border rounded-2xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-xs print:border-none print:shadow-none">
				<div class="flex items-center gap-4">
					<div class={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-base shadow-xs ${selectedAccount.type === 'agent' ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-primary/10 text-primary border border-primary/20'}`}>
						{getInitials(selectedAccount.firstName, selectedAccount.lastName)}
					</div>
					<div>
						<div class="flex items-center gap-2 flex-wrap">
							<h2 class="text-base font-bold text-foreground font-sans">
								{selectedAccount.firstName} {selectedAccount.lastName}
							</h2>
							<span class={`px-2.5 py-0.5 text-[10px] font-bold uppercase rounded-md ${selectedAccount.type === 'agent' ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-blue-500/10 text-blue-600 border border-blue-500/20'}`}>
								{selectedAccount.type === 'agent' ? 'Agent Account' : 'Customer Head'}
							</span>
							{#if selectedAccount.salesmanName}
								<span class="px-2.5 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
									Salesman: {selectedAccount.salesmanName}
								</span>
							{/if}
						</div>
						<p class="text-xs text-muted-foreground mt-0.5">
							Email: {selectedAccount.email || 'N/A'} • Phone: {selectedAccount.mobileNo || 'N/A'} • Nationality: {selectedAccount.nationality || 'Bahraini'}
							{#if selectedAccount.salesmanName}
								• <span class="font-semibold text-foreground">Salesman: {selectedAccount.salesmanName}</span>
							{/if}
						</p>
					</div>
				</div>
			</div>

			<!-- Summaries Cards Grid (4 Core Statement KPIs) -->
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-sans">
				<!-- Opening Balance Card -->
				<div class="bg-card border border-border rounded-2xl p-4 shadow-xs flex items-center gap-3">
					<div class="p-2.5 bg-muted text-muted-foreground rounded-xl">
						<Receipt class="h-5 w-5" />
					</div>
					<div>
						<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Opening Balance</p>
						<h3 class="text-base font-bold font-mono text-foreground">
							{openingBalance > 0 ? `+${openingBalance.toFixed(3)}` : openingBalance < 0 ? openingBalance.toFixed(3) : '0.000'} BHD
						</h3>
						<p class="text-[10px] text-muted-foreground">Balance brought forward</p>
					</div>
				</div>

				<!-- Total Deposited / Paid (+) -->
				<div class="bg-card border border-border rounded-2xl p-4 shadow-xs flex items-center gap-3 hover:border-emerald-500/30 transition-all">
					<div class="p-2.5 bg-emerald-500/10 text-emerald-600 rounded-xl">
						<Wallet class="h-5 w-5" />
					</div>
					<div>
						<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Total Deposited / Paid (+)</p>
						<h3 class="text-base font-bold font-mono text-emerald-600">
							+{totalCredits().toFixed(3)} BHD
						</h3>
						<p class="text-[10px] text-muted-foreground">Receipts & Deposits</p>
					</div>
				</div>

				<!-- Total Invoiced / Charges (-) -->
				<div class="bg-card border border-border rounded-2xl p-4 shadow-xs flex items-center gap-3 hover:border-red-500/30 transition-all">
					<div class="p-2.5 bg-red-500/10 text-red-600 rounded-xl">
						<ArrowUpRight class="h-5 w-5" />
					</div>
					<div>
						<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Total Invoiced / Charges (-)</p>
						<h3 class="text-base font-bold font-mono text-red-600">
							{totalDebits().toFixed(3)} BHD
						</h3>
						<p class="text-[10px] text-muted-foreground">Bookings & Charges</p>
					</div>
				</div>

				<!-- Current Wallet Balance -->
				<div class="bg-card border border-border rounded-2xl p-4 shadow-xs flex items-center gap-3 hover:border-primary/30 transition-all">
					<div class={`p-2.5 rounded-xl ${closingBalance() >= 0 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-red-500/10 text-red-600'}`}>
						<Wallet class="h-5 w-5" />
					</div>
					<div>
						<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Wallet Balance</p>
						<h3 class={`text-base font-bold font-mono ${closingBalance() >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
							{closingBalance() > 0 ? `+${closingBalance().toFixed(3)}` : closingBalance() < 0 ? closingBalance().toFixed(3) : '0.000'} BHD
						</h3>
						<p class="text-[10px] text-muted-foreground">
							{closingBalance() > 0 ? 'Prepaid funds held' : closingBalance() < 0 ? 'Outstanding balance owed to Texas' : 'Settled'}
						</p>
					</div>
				</div>
			</div>

			<!-- Operational & Cost KPIs (Frontend Only) -->
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-sans print:hidden">
				<!-- Approved Supplier Cost Paid -->
				<div class="bg-card border border-border rounded-2xl p-4 shadow-xs flex items-center gap-3 hover:border-amber-500/30 transition-all">
					<div class="p-2.5 bg-amber-500/10 text-amber-600 rounded-xl">
						<Coins class="h-5 w-5" />
					</div>
					<div>
						<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Supplier Cost Paid</p>
						<h3 class="text-base font-bold font-mono text-amber-600">
							{totalSupplierCostPaid().toFixed(3)} BHD
						</h3>
						<p class="text-[10px] text-muted-foreground">Approved supplier payouts</p>
					</div>
				</div>

				<!-- Deposits Minus Supplier Cost -->
				<div class="bg-card border border-border rounded-2xl p-4 shadow-xs flex items-center gap-3 hover:border-emerald-500/30 transition-all">
					<div class={`p-2.5 rounded-xl ${depositsLessSupplierCost() >= 0 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
						<TrendingUp class="h-5 w-5" />
					</div>
					<div>
						<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Deposits - Supplier Cost</p>
						<h3 class={`text-base font-bold font-mono ${depositsLessSupplierCost() >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
							{depositsLessSupplierCost() > 0 ? `+${depositsLessSupplierCost().toFixed(3)}` : depositsLessSupplierCost() < 0 ? depositsLessSupplierCost().toFixed(3) : '0.000'} BHD
						</h3>
						<p class="text-[10px] text-muted-foreground">Deposited minus supplier cost</p>
					</div>
				</div>

				<!-- Open Deals KPI Card (Clickable Filter) -->
				<button
					type="button"
					onclick={() => (selectedDealStatus = selectedDealStatus === 'open' ? 'all' : 'open')}
					class={[
						'bg-card border rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3 text-left transition-all cursor-pointer',
						selectedDealStatus === 'open'
							? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-500/5'
							: 'border-border hover:border-amber-500/30'
					].join(' ')}
				>
					<div class="flex items-center gap-3">
						<div class="p-2.5 bg-amber-500/10 text-amber-600 rounded-xl">
							<Clock class="h-5 w-5" />
						</div>
						<div>
							<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Open Deals</p>
							<div class="flex items-baseline gap-2">
								<h3 class="text-base font-bold font-mono text-amber-600">
									{dealStatusCounts.openCount}
								</h3>
								<span class="text-xs font-mono font-semibold text-muted-foreground">
									({dealStatusCounts.openAmount.toFixed(3)} BHD)
								</span>
							</div>
							<p class="text-[10px] text-muted-foreground">
								{selectedDealStatus === 'open' ? 'Filtered · Click to show all' : 'Operations still open · Click to filter'}
							</p>
						</div>
					</div>
				</button>

				<!-- Closed Deals KPI Card (Clickable Filter) -->
				<button
					type="button"
					onclick={() => (selectedDealStatus = selectedDealStatus === 'closed' ? 'all' : 'closed')}
					class={[
						'bg-card border rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3 text-left transition-all cursor-pointer',
						selectedDealStatus === 'closed'
							? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/5'
							: 'border-border hover:border-emerald-500/30'
					].join(' ')}
				>
					<div class="flex items-center gap-3">
						<div class="p-2.5 bg-emerald-500/10 text-emerald-600 rounded-xl">
							<CheckCircle2 class="h-5 w-5" />
						</div>
						<div>
							<p class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Closed Deals</p>
							<div class="flex items-baseline gap-2">
								<h3 class="text-base font-bold font-mono text-emerald-600">
									{dealStatusCounts.closedCount}
								</h3>
								<span class="text-xs font-mono font-semibold text-muted-foreground">
									({dealStatusCounts.closedAmount.toFixed(3)} BHD)
								</span>
							</div>
							<p class="text-[10px] text-muted-foreground">
								{selectedDealStatus === 'closed' ? 'Filtered · Click to show all' : 'Operations completed · Click to filter'}
							</p>
						</div>
					</div>
				</button>
			</div>

			<!-- In-Table Live Search Bar -->
			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
				<div class="flex items-center gap-2 flex-1 max-w-xl">
					<div class="relative flex-1 max-w-md">
						<Search class="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
						<input
							type="text"
							placeholder="Search by narration, type, or status..."
							bind:value={searchFilter}
							class="w-full text-xs pl-9 pr-8 py-2 border border-border rounded-xl bg-background text-foreground focus:outline-none shadow-xs"
						/>
						{#if searchFilter}
							<button 
								type="button"
								onclick={() => (searchFilter = '')} 
								class="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
							>
								<X class="h-3.5 w-3.5" />
							</button>
						{/if}
					</div>
					{#if hasActiveRowFilters}
						<button
							type="button"
							onclick={clearRowFilters}
							class="px-2.5 py-2 text-[11px] font-semibold border border-border rounded-xl bg-background hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer whitespace-nowrap"
						>
							Clear Filters
						</button>
					{/if}
				</div>
				<div class="flex items-center gap-2 flex-wrap text-xs text-muted-foreground font-mono">
					{#if hasActiveRowFilters}
						<span class="px-2 py-0.5 rounded-lg bg-muted border border-border text-[11px]">
							Filtered Debit: <strong class="text-red-600">{filteredDebitsTotal().toFixed(3)}</strong>
							{#if filteredCreditsTotal() > 0}
								• Credit: <strong class="text-emerald-600">+{filteredCreditsTotal().toFixed(3)}</strong>
							{/if}
							{#if filteredSupplierCostTotal() > 0}
								• Supplier Cost: <strong class="text-amber-600">{filteredSupplierCostTotal().toFixed(3)}</strong>
							{/if}
						</span>
					{/if}
					<span>
						Showing {filteredLedgerEntries().length} of {ledgerEntries.length} statement entries
					</span>
				</div>
			</div>

			<!-- Ledger Transactions Table -->
			{#if filteredLedgerEntries().length > 0 || openingBalance !== 0}
				<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-xs print:border-none print:shadow-none">
					<div class="overflow-x-auto">
						<table class="w-full min-w-[1050px] text-left border-collapse text-xs">
							<thead>
								<tr class="bg-muted/40 border-b border-border text-muted-foreground font-semibold print:bg-transparent uppercase text-[10px] tracking-wider">
									<th class="p-4 w-32">Date</th>
									<th class="p-4 w-28">Type</th>
									<th class="p-4">Reference Narration</th>
									<th class="p-4 w-32">Payment Method</th>
									<th class="p-4 w-36">Process Status</th>
									<th class="p-4 w-28">Deal Status</th>
									<th class="p-4 text-right w-32 text-amber-600 print:hidden">Supplier Cost</th>
									<th class="p-4 text-right w-28 text-red-600">Debit (-)</th>
									<th class="p-4 text-right w-28 text-emerald-600">Credit (+)</th>
									<th class="p-4 text-right w-32 text-foreground font-bold">Running Bal</th>
									<th class="p-4 text-center w-24 print:hidden">Action</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-border/60 font-mono">
								<!-- Opening Balance Row -->
								<tr class="bg-muted/20 font-semibold text-xs border-b border-border/80">
									<td class="p-4 text-muted-foreground font-sans">{startDate ? formatDateOnly(startDate) : '-'}</td>
									<td class="p-4"><span class="px-2 py-0.5 text-[9px] font-bold uppercase rounded-md bg-muted border border-border text-muted-foreground">OPENING</span></td>
									<td class="p-4 font-sans text-foreground font-medium" colspan="2">OPENING BALANCE - Balance Brought Forward</td>
									<td class="p-4"></td>
									<td class="p-4"></td>
									<td class="p-4 print:hidden"></td>
									<td class="p-4 text-right text-muted-foreground font-sans">-</td>
									<td class="p-4 text-right text-muted-foreground font-sans">-</td>
									<td class={`p-4 text-right font-mono font-bold ${openingBalance > 0 ? 'text-emerald-600' : openingBalance < 0 ? 'text-red-600' : 'text-foreground'}`}>
										{openingBalance > 0 ? `+${openingBalance.toFixed(3)}` : openingBalance.toFixed(3)}
									</td>
									<td class="p-4 print:hidden"></td>
								</tr>

								{#each filteredLedgerEntries() as row}
									{@const detailUrl = getBookingDetailUrl(row)}
									{@const statusBadge = getProcessingStatusBadge(row.processingStatus)}
									<tr class="hover:bg-muted/20 transition-colors">
										<td class="p-4 text-muted-foreground font-sans"><DateDisplay value={row.createdAt} /></td>
										<td class="p-4">
											<span class="px-2 py-0.5 text-[9px] font-bold uppercase rounded-md bg-muted border border-border text-foreground">
												{row.type}
											</span>
										</td>
										<td class="p-4 font-sans text-muted-foreground truncate max-w-md">
											{#if detailUrl}
												<a 
													href={detailUrl} 
													target="_blank"
													rel="noopener noreferrer"
													class="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary hover:underline transition-colors group"
												>
													<span>{row.description}</span>
													<ExternalLink class="h-3 w-3 text-muted-foreground group-hover:text-primary transition-colors shrink-0 print:hidden" />
												</a>
											{:else}
												<span>{row.description}</span>
											{/if}
										</td>
										<td class="p-4 font-sans">
											{#if row.paymentMethod}
												<span class="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-muted/80 text-foreground border border-border">
													{row.paymentMethod}
												</span>
											{:else}
												<span class="text-muted-foreground/35 font-normal">—</span>
											{/if}
										</td>
										<td class="p-4 font-sans">
											{#if statusBadge}
												<span class={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${statusBadge.className}`}>
													{statusBadge.label}
												</span>
											{:else}
												<span class="text-muted-foreground/35 font-normal">—</span>
											{/if}
										</td>
										<td class="p-4 font-sans">
											{#if row.isDealClosed === true}
												<span class="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 whitespace-nowrap dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
													Closed Deal
												</span>
											{:else if row.isDealClosed === false}
												<span class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 whitespace-nowrap dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
													Open Deal
												</span>
											{:else}
												<span class="text-muted-foreground/35 font-normal">—</span>
											{/if}
										</td>
										<td class="p-4 text-right font-bold print:hidden">
											{#if row.approvedSupplierCost !== null && row.approvedSupplierCost !== undefined}
												{#if Number(row.approvedSupplierCost) > 0}
													<span class="text-amber-600 dark:text-amber-400">
														<MoneyDisplay amount={Number(row.approvedSupplierCost)} />
													</span>
												{:else}
													<span class="text-muted-foreground/60 font-normal">0.000</span>
												{/if}
											{:else}
												<span class="text-muted-foreground/35 font-normal font-sans">—</span>
											{/if}
										</td>
										<td class="p-4 text-right text-red-600 font-bold">
											{#if row.debit > 0}
												<MoneyDisplay amount={row.debit} />
											{:else}
												<span class="text-muted-foreground/35 font-normal font-sans">—</span>
											{/if}
										</td>
										<td class="p-4 text-right text-emerald-600 font-bold">
											{#if row.credit > 0}
												<MoneyDisplay amount={row.credit} />
											{:else}
												<span class="text-muted-foreground/35 font-normal font-sans">—</span>
											{/if}
										</td>
										<td class={`p-4 text-right font-mono font-bold ${row.runningBalance > 0 ? 'text-emerald-600' : row.runningBalance < 0 ? 'text-red-600' : 'text-foreground'}`}>
											{row.runningBalance > 0 ? `+${Number(row.runningBalance).toFixed(3)}` : Number(row.runningBalance).toFixed(3)}
										</td>
										<td class="p-4 text-center font-sans print:hidden">
											{#if detailUrl}
												<a
													href={detailUrl}
													target="_blank"
													rel="noopener noreferrer"
													class="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-primary/30 rounded-lg text-primary hover:bg-primary/10 transition-colors"
													title="Open details in new tab"
												>
													<span>View</span>
													<ExternalLink class="h-3 w-3" />
												</a>
											{:else}
												<span class="text-muted-foreground/40 font-normal">—</span>
											{/if}
										</td>
									</tr>
								{/each}

								<!-- Closing Totals Row -->
								<tr class="bg-muted/40 font-bold text-xs border-t-2 border-border text-foreground">
									<td class="p-4 font-sans">TOTALS</td>
									<td class="p-4 font-sans">{ledgerEntries.length} Entries</td>
									<td class="p-4 font-sans" colspan="2">Total Movements & Closing Balance</td>
									<td class="p-4"></td>
									<td class="p-4"></td>
									<td class="p-4 text-right text-amber-600 print:hidden">{totalSupplierCostPaid().toFixed(3)}</td>
									<td class="p-4 text-right text-red-600">{totalDebits().toFixed(3)}</td>
									<td class="p-4 text-right text-emerald-600">+{totalCredits().toFixed(3)}</td>
									<td class={`p-4 text-right font-mono font-bold ${closingBalance() > 0 ? 'text-emerald-600' : closingBalance() < 0 ? 'text-red-600' : 'text-foreground'}`}>
										{closingBalance() > 0 ? `+${closingBalance().toFixed(3)}` : closingBalance().toFixed(3)}
									</td>
									<td class="p-4 print:hidden"></td>
								</tr>
							</tbody>
						</table>
					</div>
				</div>
			{:else}
				<div class="bg-card border border-border rounded-2xl p-12 text-center text-muted-foreground text-xs shadow-xs space-y-2">
					<p class="font-semibold text-foreground text-sm">No statement entries match your filter criteria.</p>
					<p class="text-xs text-muted-foreground">Try clearing date ranges or search terms to view all transactions.</p>
				</div>
			{/if}
		{/if}
	{:else}
		<!-- Empty State -->
		<div class="bg-card border border-border rounded-2xl p-16 text-center shadow-xs space-y-4">
			<div class="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
				<Sparkles class="h-8 w-8" />
			</div>
			<div class="max-w-md mx-auto space-y-1">
				<h3 class="text-base font-bold text-foreground">Select an Account to View Ledger Statement</h3>
				<p class="text-xs text-muted-foreground">
					Choose any Customer Head or Agent Account from the search dropdown above to explore chronological debit & credit postings and running balances.
				</p>
			</div>
		</div>
	{/if}

	<!-- Printable Footer (Print Mode Only) -->
	<div class="hidden print:block border-t pt-8 mt-12 text-xs text-gray-600 font-mono">
		<div class="flex justify-between items-end">
			<div>
				<p>Prepared By: Texas Accounts Department</p>
				<p>Thank you for choosing Texas Travel.</p>
			</div>
			<div class="text-right pt-2 italic text-gray-600">
				This is computer generated document no signature required
			</div>
		</div>
	</div>
</div>
