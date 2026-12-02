import { ItemView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import type HealthMedsPlugin from "../main";
import { DoctorVisit, Medication, Receipt } from "../types";
import { MedicationModal } from "../modals/medicationModal";
import { ReceiptModal } from "../modals/receiptModal";
import { VisitModal } from "../modals/visitModal";

export const VIEW_TYPE_HEALTH_MEDS = "health-meds-dashboard-view";

type DashboardTab = "active" | "discontinued" | "pharmacy" | "receipts" | "visits";

export class HealthMedsDashboardView extends ItemView {
	plugin: HealthMedsPlugin;
	activeTab: DashboardTab = "active";
	searchQuery = "";

	constructor(leaf: WorkspaceLeaf, plugin: HealthMedsPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_HEALTH_MEDS;
	}

	getDisplayText(): string {
		return "Health Meds";
	}

	getIcon(): string {
		return "pill";
	}

	async onOpen(): Promise<void> {
		this.registerEvent(
			this.app.metadataCache.on("changed", () => {
				this.render();
			})
		);
		this.registerEvent(
			this.app.vault.on("delete", () => {
				this.render();
			})
		);
		this.render();
	}

	async onClose(): Promise<void> {
		this.contentEl.empty();
	}

	private async openLinkedNote(wikiOrName: string, sourcePath: string): Promise<void> {
		const cleanName = this.plugin.vaultService.stripWikiLink(wikiOrName);
		const target = this.app.metadataCache.getFirstLinkpathDest(cleanName, sourcePath);
		if (target instanceof TFile) {
			await this.app.workspace.getLeaf("tab").openFile(target);
		} else {
			new Notice(`Note "${cleanName}" not found.`);
		}
	}

	render(): void {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass("hm-dashboard");

		const allMeds = this.plugin.vaultService.getMedications();
		const activeMeds = allMeds.filter((m) => m.status === "Active");
		const discontinuedMeds = allMeds.filter((m) => m.status === "Discontinued");
		const shoppingItems = activeMeds.filter((m) => m.toBuy);
		const receipts = this.plugin.vaultService.getReceipts();
		const visits = this.plugin.vaultService.getVisits();

		// Top Sticky Header
		const header = container.createDiv({ cls: "hm-header" });
		const titleRow = header.createDiv({ cls: "hm-title-row" });
		titleRow.createEl("h2", { text: "Health Meds" });

		// Context-aware primary button
		const addBtnLabel =
			this.activeTab === "receipts"
				? "+ Add Receipt"
				: this.activeTab === "visits"
				? "+ Add Visit"
				: "+ Add Medication";

		const addBtn = titleRow.createEl("button", {
			text: addBtnLabel,
			cls: "hm-btn mod-cta",
		});
		addBtn.addEventListener("click", () => {
			if (this.activeTab === "receipts") {
				new ReceiptModal(this.app, this.plugin.vaultService, () => {
					this.render();
				}).open();
			} else if (this.activeTab === "visits") {
				new VisitModal(this.app, this.plugin.vaultService, () => {
					this.render();
				}).open();
			} else {
				new MedicationModal(this.app, this.plugin.vaultService, () => {
					this.render();
				}).open();
			}
		});

		// 5 Navigation Tabs
		const tabBar = header.createDiv({ cls: "hm-tab-bar" });
		const tabs: { id: DashboardTab; label: string }[] = [
			{ id: "active", label: `Active (${activeMeds.length})` },
			{ id: "discontinued", label: `Discontinued (${discontinuedMeds.length})` },
			{ id: "pharmacy", label: `Pharmacy List (${shoppingItems.length})` },
			{ id: "receipts", label: `Receipts (${receipts.length})` },
			{ id: "visits", label: `Visits (${visits.length})` },
		];

		for (const t of tabs) {
			const btn = tabBar.createEl("button", {
				text: t.label,
				cls: `hm-tab-btn ${this.activeTab === t.id ? "is-active" : ""}`,
			});
			btn.addEventListener("click", () => {
				this.activeTab = t.id;
				this.render();
			});
		}

		// Tab Body
		const body = container.createDiv({ cls: "hm-body" });

		if (this.activeTab === "active") {
			this.renderMedicationList(body, activeMeds, true);
		} else if (this.activeTab === "discontinued") {
			this.renderMedicationList(body, discontinuedMeds, false);
		} else if (this.activeTab === "pharmacy") {
			this.renderPharmacyList(body, shoppingItems);
		} else if (this.activeTab === "receipts") {
			this.renderReceiptsList(body, receipts);
		} else {
			this.renderVisitsList(body, visits);
		}
	}

	private renderMedicationList(
		parent: HTMLElement,
		meds: Medication[],
		isActiveList: boolean
	): void {
		const searchWrap = parent.createDiv({ cls: "hm-search-wrap" });
		const searchInput = searchWrap.createEl("input", {
			type: "search",
			placeholder: "Search generic name, brand, or purpose...",
			cls: "hm-search-input",
			value: this.searchQuery,
		});
		searchInput.addEventListener("input", () => {
			this.searchQuery = searchInput.value;
			this.renderCardsOnly(listContainer, meds, isActiveList);
		});

		const listContainer = parent.createDiv({ cls: "hm-card-list" });
		this.renderCardsOnly(listContainer, meds, isActiveList);
	}

	private renderCardsOnly(
		listContainer: HTMLElement,
		meds: Medication[],
		isActiveList: boolean
	): void {
		listContainer.empty();
		const q = this.searchQuery.trim().toLowerCase();
		const filtered = q
			? meds.filter(
					(m) =>
						m.genericName.toLowerCase().includes(q) ||
						m.brandName.toLowerCase().includes(q) ||
						m.purpose.toLowerCase().includes(q)
			  )
			: meds;

		if (filtered.length === 0) {
			const empty = listContainer.createDiv({ cls: "hm-empty-state" });
			empty.createEl("p", {
				text: q
					? "No medications match your search."
					: isActiveList
					? 'No active medications yet. Tap "+ Add Medication" to create your first entry.'
					: "No discontinued medications.",
			});
			return;
		}

		const currency = this.plugin.settings.currencySymbol;

		for (const med of filtered) {
			const card = listContainer.createDiv({
				cls: `hm-card ${isActiveList ? "" : "is-muted"}`,
			});

			const topRow = card.createDiv({ cls: "hm-card-top" });
			const nameBlock = topRow.createDiv({ cls: "hm-card-names" });
			nameBlock.createEl("strong", {
				text: med.genericName,
				cls: "hm-generic-name",
			});
			if (med.brandName) {
				nameBlock.createEl("span", {
					text: ` (${med.brandName})`,
					cls: "hm-brand-name",
				});
			}

			topRow.createEl("span", {
				text: `${currency}${med.unitPrice.toFixed(2)} / ${med.unitType}`,
				cls: "hm-price-badge",
			});

			if (med.dosage) {
				card.createDiv({ text: med.dosage, cls: "hm-dosage-line" });
			}
			if (med.purpose) {
				card.createDiv({ text: `Purpose: ${med.purpose}`, cls: "hm-purpose-line" });
			}

			if (isActiveList && (med.currentBatch || med.nextBatch)) {
				const batchRow = card.createDiv({ cls: "hm-batch-row" });
				if (med.currentBatch) {
					batchRow.createEl("span", {
						text: `In Use: ${med.currentBatch}`,
						cls: "hm-batch-pill is-current",
					});
				}
				if (med.nextBatch) {
					batchRow.createEl("span", {
						text: `Next: ${med.nextBatch}`,
						cls: "hm-batch-pill is-next",
					});
				}
				if (med.currentBatch) {
					const finishBtn = batchRow.createEl("button", {
						text: "Finish Batch",
						cls: "hm-btn hm-btn-small",
					});
					finishBtn.addEventListener("click", async () => {
						await this.plugin.vaultService.finishCurrentBatch(med);
						new Notice(
							med.nextBatch
								? `Promoted ${med.nextBatch} to In Use`
								: `Cleared current batch for ${med.genericName}`
						);
						this.render();
					});
				}
			}

			const actions = card.createDiv({ cls: "hm-card-actions" });

			if (isActiveList) {
				const buyBtn = actions.createEl("button", {
					text: med.toBuy ? "✓ In Pharmacy List" : "+ Add to Buy",
					cls: `hm-btn ${med.toBuy ? "is-selected" : ""}`,
				});
				buyBtn.addEventListener("click", async () => {
					await this.plugin.vaultService.toggleBuyStatus(med, !med.toBuy);
					new Notice(
						!med.toBuy
							? `Added ${med.genericName} to Pharmacy List`
							: `Removed ${med.genericName} from Pharmacy List`
					);
					this.render();
				});
			} else {
				const reactivateBtn = actions.createEl("button", {
					text: "Reactivate",
					cls: "hm-btn",
				});
				reactivateBtn.addEventListener("click", async () => {
					await this.plugin.vaultService.setMedicationStatus(med, "Active");
					new Notice(`Reactivated ${med.genericName}`);
					this.render();
				});
			}

			const editBtn = actions.createEl("button", {
				text: "Edit",
				cls: "hm-btn",
			});
			editBtn.addEventListener("click", () => {
				new MedicationModal(
					this.app,
					this.plugin.vaultService,
					() => this.render(),
					med
				).open();
			});

			const openNoteBtn = actions.createEl("button", {
				text: "Open Note",
				cls: "hm-btn",
			});
			openNoteBtn.addEventListener("click", async () => {
				const file = this.app.vault.getAbstractFileByPath(med.filePath);
				if (file instanceof TFile) {
					await this.app.workspace.getLeaf("tab").openFile(file);
				}
			});
		}
	}

	private renderPharmacyList(parent: HTMLElement, items: Medication[]): void {
		const currency = this.plugin.settings.currencySymbol;
		const grandTotal = items.reduce(
			(sum, item) => sum + (item.buyQuantity > 0 ? item.buyQuantity : 1) * item.unitPrice,
			0
		);

		const summaryBanner = parent.createDiv({ cls: "hm-summary-banner" });
		const totalInfo = summaryBanner.createDiv({ cls: "hm-total-info" });
		totalInfo.createDiv({
			text: "Estimated Pharmacy Total",
			cls: "hm-total-label",
		});
		totalInfo.createDiv({
			text: `${currency}${grandTotal.toFixed(2)}`,
			cls: "hm-total-amount",
		});
		totalInfo.createDiv({
			text: `${items.length} item${items.length === 1 ? "" : "s"} queued`,
			cls: "hm-total-sub",
		});

		const bannerActions = summaryBanner.createDiv({ cls: "hm-banner-actions" });

		const openNoteBtn = bannerActions.createEl("button", {
			text: "Open Pharmacist Note",
			cls: "hm-btn mod-cta",
		});
		openNoteBtn.addEventListener("click", async () => {
			const file = await this.plugin.vaultService.syncShoppingListNow();
			await this.app.workspace.getLeaf("tab").openFile(file);
		});

		if (items.length > 0) {
			const purchasedBtn = bannerActions.createEl("button", {
				text: "Mark Purchased",
				cls: "hm-btn",
			});
			purchasedBtn.addEventListener("click", async () => {
				await this.plugin.vaultService.markShoppingListPurchased(items);
				new Notice("Batches rotated into Active Meds and Pharmacy List cleared.");
				this.render();
			});

			const clearBtn = bannerActions.createEl("button", {
				text: "Clear List",
				cls: "hm-btn",
			});
			clearBtn.addEventListener("click", async () => {
				await this.plugin.vaultService.clearShoppingList(items);
				new Notice("Cleared Pharmacy List.");
				this.render();
			});
		}

		if (items.length === 0) {
			const empty = parent.createDiv({ cls: "hm-empty-state" });
			empty.createEl("p", {
				text: 'Your Pharmacy List is empty. Tap "+ Add to Buy" on any medication in the Active tab to build your counter list.',
			});
			return;
		}

		const listContainer = parent.createDiv({ cls: "hm-card-list" });

		for (const med of items) {
			const qty = med.buyQuantity > 0 ? med.buyQuantity : 1;
			const subtotal = qty * med.unitPrice;

			const card = listContainer.createDiv({ cls: "hm-card" });

			const topRow = card.createDiv({ cls: "hm-card-top" });
			const nameBlock = topRow.createDiv({ cls: "hm-card-names" });
			nameBlock.createEl("strong", {
				text: med.genericName,
				cls: "hm-generic-name",
			});
			if (med.brandName) {
				nameBlock.createEl("span", {
					text: ` (${med.brandName})`,
					cls: "hm-brand-name",
				});
			}

			topRow.createEl("span", {
				text: `${currency}${subtotal.toFixed(2)}`,
				cls: "hm-subtotal-badge",
			});

			if (med.dosage) {
				card.createDiv({ text: med.dosage, cls: "hm-dosage-line" });
			}

			card.createDiv({
				text: `${qty} ${med.unitType}${qty > 1 && !med.unitType.endsWith("s") ? "s" : ""} × ${currency}${med.unitPrice.toFixed(2)} each`,
				cls: "hm-calc-line",
			});

			const controlsRow = card.createDiv({ cls: "hm-pharmacy-controls" });

			const qtyGroup = controlsRow.createDiv({ cls: "hm-qty-group" });
			const minusBtn = qtyGroup.createEl("button", {
				text: "−",
				cls: "hm-btn hm-qty-btn",
			});
			minusBtn.addEventListener("click", async () => {
				if (qty > 1) {
					await this.plugin.vaultService.updateBuyDetails(
						med,
						qty - 1,
						med.pendingBatch
					);
					this.render();
				}
			});

			const qtyInput = qtyGroup.createEl("input", {
				type: "number",
				value: String(qty),
				cls: "hm-qty-input",
			});
			qtyInput.min = "1";
			qtyInput.addEventListener("change", async () => {
				const parsed = parseInt(qtyInput.value, 10);
				await this.plugin.vaultService.updateBuyDetails(
					med,
					isNaN(parsed) || parsed < 1 ? 1 : parsed,
					med.pendingBatch
				);
				this.render();
			});

			const plusBtn = qtyGroup.createEl("button", {
				text: "+",
				cls: "hm-btn hm-qty-btn",
			});
			plusBtn.addEventListener("click", async () => {
				await this.plugin.vaultService.updateBuyDetails(
					med,
					qty + 1,
					med.pendingBatch
				);
				this.render();
			});

			const batchGroup = controlsRow.createDiv({ cls: "hm-batch-input-group" });
			batchGroup.createEl("span", {
				text: "Batch #:",
				cls: "hm-batch-label",
			});
			const batchInput = batchGroup.createEl("input", {
				type: "text",
				value: med.pendingBatch,
				placeholder: "B-YYMMDD",
				cls: "hm-batch-input",
			});
			batchInput.addEventListener("change", async () => {
				await this.plugin.vaultService.updateBuyDetails(
					med,
					qty,
					batchInput.value
				);
				this.render();
			});

			const removeBtn = controlsRow.createEl("button", {
				text: "Remove",
				cls: "hm-btn",
			});
			removeBtn.addEventListener("click", async () => {
				await this.plugin.vaultService.toggleBuyStatus(med, false);
				new Notice(`Removed ${med.genericName} from Pharmacy List`);
				this.render();
			});
		}
	}

	private renderReceiptsList(parent: HTMLElement, receipts: Receipt[]): void {
		const currency = this.plugin.settings.currencySymbol;
		const totalSpent = receipts.reduce((sum, r) => sum + r.totalAmount, 0);

		const summaryBanner = parent.createDiv({ cls: "hm-summary-banner" });
		const totalInfo = summaryBanner.createDiv({ cls: "hm-total-info" });
		totalInfo.createDiv({
			text: "Total Recorded Receipts",
			cls: "hm-total-label",
		});
		totalInfo.createDiv({
			text: `${currency}${totalSpent.toFixed(2)}`,
			cls: "hm-total-amount",
		});
		totalInfo.createDiv({
			text: `${receipts.length} receipt${receipts.length === 1 ? "" : "s"} logged`,
			cls: "hm-total-sub",
		});

		const bannerActions = summaryBanner.createDiv({ cls: "hm-banner-actions" });
		const newReceiptBtn = bannerActions.createEl("button", {
			text: "+ Log New Receipt",
			cls: "hm-btn mod-cta",
		});
		newReceiptBtn.addEventListener("click", () => {
			new ReceiptModal(this.app, this.plugin.vaultService, () => {
				this.render();
			}).open();
		});

		if (receipts.length === 0) {
			const empty = parent.createDiv({ cls: "hm-empty-state" });
			empty.createEl("p", {
				text: 'No medical receipts logged yet. Tap "+ Log New Receipt" to record a purchase and attach your receipt screenshot.',
			});
			return;
		}

		const listContainer = parent.createDiv({ cls: "hm-card-list" });

		for (const receipt of receipts) {
			const card = listContainer.createDiv({ cls: "hm-card" });

			const topRow = card.createDiv({ cls: "hm-card-top" });
			const titleBlock = topRow.createDiv({ cls: "hm-card-names" });
			titleBlock.createEl("strong", {
				text: receipt.pharmacy,
				cls: "hm-generic-name",
			});
			if (receipt.date) {
				titleBlock.createEl("span", {
					text: ` • ${receipt.date}`,
					cls: "hm-brand-name",
				});
			}

			topRow.createEl("span", {
				text: `${currency}${receipt.totalAmount.toFixed(2)}`,
				cls: "hm-price-badge",
			});

			// Clickable Linked Medications Pills
			if (receipt.medications.length > 0) {
				const tagRow = card.createDiv({ cls: "hm-tag-row" });
				for (const medWiki of receipt.medications) {
					const cleanName = this.plugin.vaultService.stripWikiLink(medWiki);
					const tagBtn = tagRow.createEl("button", {
						text: cleanName,
						cls: "hm-med-tag",
					});
					tagBtn.addEventListener("click", () => {
						this.openLinkedNote(medWiki, receipt.filePath);
					});
				}
			}

			if (receipt.batchNumbers.length > 0) {
				const batchRow = card.createDiv({ cls: "hm-batch-row" });
				for (const b of receipt.batchNumbers) {
					batchRow.createEl("span", {
						text: `Batch: ${b}`,
						cls: "hm-batch-pill is-current",
					});
				}
			}

			if (receipt.imageLink) {
				const imgFile = this.app.metadataCache.getFirstLinkpathDest(
					receipt.imageLink,
					receipt.filePath
				);
				if (imgFile instanceof TFile) {
					const imgWrap = card.createDiv({ cls: "hm-receipt-thumb-wrap" });
					const imgEl = imgWrap.createEl("img", {
						cls: "hm-receipt-thumb",
						attr: {
							src: this.app.vault.getResourcePath(imgFile),
							alt: receipt.imageLink,
						},
					});
					imgEl.addEventListener("click", async () => {
						await this.app.workspace.getLeaf("tab").openFile(imgFile);
					});
				}
			}

			const actions = card.createDiv({ cls: "hm-card-actions" });

			const editBtn = actions.createEl("button", {
				text: "Edit",
				cls: "hm-btn",
			});
			editBtn.addEventListener("click", () => {
				new ReceiptModal(
					this.app,
					this.plugin.vaultService,
					() => this.render(),
					receipt
				).open();
			});

			const openNoteBtn = actions.createEl("button", {
				text: "Open Note",
				cls: "hm-btn",
			});
			openNoteBtn.addEventListener("click", async () => {
				const file = this.app.vault.getAbstractFileByPath(receipt.filePath);
				if (file instanceof TFile) {
					await this.app.workspace.getLeaf("tab").openFile(file);
				}
			});
		}
	}

	private renderVisitsList(parent: HTMLElement, visits: DoctorVisit[]): void {
		const summaryBanner = parent.createDiv({ cls: "hm-summary-banner" });
		const totalInfo = summaryBanner.createDiv({ cls: "hm-total-info" });
		totalInfo.createDiv({
			text: "Doctor & Hospital Visits",
			cls: "hm-total-label",
		});
		totalInfo.createDiv({
			text: `${visits.length} Visit${visits.length === 1 ? "" : "s"}`,
			cls: "hm-total-amount",
		});
		totalInfo.createDiv({
			text: "Consultations & prescribed medications",
			cls: "hm-total-sub",
		});

		const bannerActions = summaryBanner.createDiv({ cls: "hm-banner-actions" });
		const newVisitBtn = bannerActions.createEl("button", {
			text: "+ Log New Visit",
			cls: "hm-btn mod-cta",
		});
		newVisitBtn.addEventListener("click", () => {
			new VisitModal(this.app, this.plugin.vaultService, () => {
				this.render();
			}).open();
		});

		if (visits.length === 0) {
			const empty = parent.createDiv({ cls: "hm-empty-state" });
			empty.createEl("p", {
				text: 'No doctor or hospital visits recorded yet. Tap "+ Log New Visit" to record a consultation and link prescribed medications.',
			});
			return;
		}

		const listContainer = parent.createDiv({ cls: "hm-card-list" });

		for (const visit of visits) {
			const card = listContainer.createDiv({ cls: "hm-card" });

			const topRow = card.createDiv({ cls: "hm-card-top" });
			const titleBlock = topRow.createDiv({ cls: "hm-card-names" });
			titleBlock.createEl("strong", {
				text: visit.doctor || visit.facility || "Consultation",
				cls: "hm-generic-name",
			});
			if (visit.doctor && visit.facility) {
				titleBlock.createEl("span", {
					text: ` • ${visit.facility}`,
					cls: "hm-brand-name",
				});
			}

			if (visit.date) {
				topRow.createEl("span", {
					text: visit.date,
					cls: "hm-price-badge",
				});
			}

			if (visit.diagnosis) {
				card.createDiv({
					text: `Diagnosis: ${visit.diagnosis}`,
					cls: "hm-dosage-line",
				});
			}

			// Clickable Prescribed Medications Pills
			if (visit.medications.length > 0) {
				const tagRow = card.createDiv({ cls: "hm-tag-row" });
				for (const medWiki of visit.medications) {
					const cleanName = this.plugin.vaultService.stripWikiLink(medWiki);
					const tagBtn = tagRow.createEl("button", {
						text: cleanName,
						cls: "hm-med-tag",
					});
					tagBtn.addEventListener("click", () => {
						this.openLinkedNote(medWiki, visit.filePath);
					});
				}
			}

			const actions = card.createDiv({ cls: "hm-card-actions" });

			const editBtn = actions.createEl("button", {
				text: "Edit",
				cls: "hm-btn",
			});
			editBtn.addEventListener("click", () => {
				new VisitModal(
					this.app,
					this.plugin.vaultService,
					() => this.render(),
					visit
				).open();
			});

			const openNoteBtn = actions.createEl("button", {
				text: "Open Note",
				cls: "hm-btn",
			});
			openNoteBtn.addEventListener("click", async () => {
				const file = this.app.vault.getAbstractFileByPath(visit.filePath);
				if (file instanceof TFile) {
					await this.app.workspace.getLeaf("tab").openFile(file);
				}
			});
		}
	}
}
