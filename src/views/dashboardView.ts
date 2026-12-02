import { ItemView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import type HealthMedsPlugin from "../main";
import { Medication } from "../types";
import { MedicationModal } from "../modals/medicationModal";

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

	render(): void {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass("hm-dashboard");

		const allMeds = this.plugin.vaultService.getMedications();
		const activeMeds = allMeds.filter((m) => m.status === "Active");
		const discontinuedMeds = allMeds.filter((m) => m.status === "Discontinued");
		const buyCount = activeMeds.filter((m) => m.toBuy).length;

		// Top Sticky Header
		const header = container.createDiv({ cls: "hm-header" });
		const titleRow = header.createDiv({ cls: "hm-title-row" });
		titleRow.createEl("h2", { text: "Health Meds" });

		const addBtn = titleRow.createEl("button", {
			text: "+ Add Medication",
			cls: "hm-btn mod-cta",
		});
		addBtn.addEventListener("click", () => {
			new MedicationModal(this.app, this.plugin.vaultService, () => {
				this.render();
			}).open();
		});

		// 5 Navigation Tabs
		const tabBar = header.createDiv({ cls: "hm-tab-bar" });
		const tabs: { id: DashboardTab; label: string }[] = [
			{ id: "active", label: `Active (${activeMeds.length})` },
			{ id: "discontinued", label: `Discontinued (${discontinuedMeds.length})` },
			{ id: "pharmacy", label: `Pharmacy List (${buyCount})` },
			{ id: "receipts", label: "Receipts" },
			{ id: "visits", label: "Visits" },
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
			this.renderPlaceholder(
				body,
				"Pharmacy Shopping List (Increment 6.2)",
				`${buyCount} medication(s) currently queued for purchase. Increment 6.2 will add quantities, line subtotals, grand totals, and automatic sync to ${this.plugin.settings.storageFolder}/${this.plugin.settings.shoppingListFilename}.`
			);
		} else if (this.activeTab === "receipts") {
			this.renderPlaceholder(
				body,
				"Medical Receipts (Increment 6.3)",
				"Log purchase receipts with attached screenshots from anywhere in your vault and link them to your medications."
			);
		} else {
			this.renderPlaceholder(
				body,
				"Doctor & Hospital Visits (Increment 6.4)",
				"Record doctor consultations and hospital visits and link prescribed medications directly to your master list."
			);
		}
	}

	private renderMedicationList(
		parent: HTMLElement,
		meds: Medication[],
		isActiveList: boolean
	): void {
		// Search Bar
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

			// Top row: Generic Name + Brand + Price badge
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

			// Dosage & Purpose
			if (med.dosage) {
				card.createDiv({ text: med.dosage, cls: "hm-dosage-line" });
			}
			if (med.purpose) {
				card.createDiv({ text: `Purpose: ${med.purpose}`, cls: "hm-purpose-line" });
			}

			// FIFO Batch Tracker Row (Active meds only)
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

			// Action Footer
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

	private renderPlaceholder(parent: HTMLElement, title: string, desc: string): void {
		const box = parent.createDiv({ cls: "hm-empty-state" });
		box.createEl("h3", { text: title });
		box.createEl("p", { text: desc });
	}
}
