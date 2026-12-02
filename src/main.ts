import { Plugin, WorkspaceLeaf } from "obsidian";
import { DEFAULT_SETTINGS, HealthMedsSettings } from "./types";
import { HealthMedsSettingTab } from "./settings";
import { VaultService } from "./storage/vaultService";
import {
	HealthMedsDashboardView,
	VIEW_TYPE_HEALTH_MEDS,
} from "./views/dashboardView";
import { MedicationModal } from "./modals/medicationModal";
import { ReceiptModal } from "./modals/receiptModal";
import { VisitModal } from "./modals/visitModal";

export default class HealthMedsPlugin extends Plugin {
	settings: HealthMedsSettings;
	vaultService: VaultService;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.vaultService = new VaultService(this.app, this.settings);

		this.registerView(
			VIEW_TYPE_HEALTH_MEDS,
			(leaf) => new HealthMedsDashboardView(leaf, this)
		);

		this.addRibbonIcon("pill", "Open Health Meds", () => {
			this.activateView();
		});

		this.addCommand({
			id: "open-health-meds-dashboard",
			name: "Open Dashboard",
			callback: () => {
				this.activateView();
			},
		});

		this.addCommand({
			id: "add-health-medication",
			name: "Add Medication",
			callback: () => {
				new MedicationModal(this.app, this.vaultService, () => {
					this.refreshOpenViews();
				}).open();
			},
		});

		this.addCommand({
			id: "log-health-receipt",
			name: "Log Medical Receipt",
			callback: () => {
				new ReceiptModal(this.app, this.vaultService, () => {
					this.refreshOpenViews();
				}).open();
			},
		});

		this.addCommand({
			id: "log-health-visit",
			name: "Log Doctor / Hospital Visit",
			callback: () => {
				new VisitModal(this.app, this.vaultService, () => {
					this.refreshOpenViews();
				}).open();
			},
		});

		this.addSettingTab(new HealthMedsSettingTab(this.app, this));
	}

	refreshOpenViews(): void {
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_HEALTH_MEDS);
		for (const leaf of leaves) {
			if (leaf.view instanceof HealthMedsDashboardView) {
				leaf.view.render();
			}
		}
	}

	async activateView(): Promise<void> {
		const { workspace } = this.app;
		let leaf: WorkspaceLeaf | null = null;
		const leaves = workspace.getLeavesOfType(VIEW_TYPE_HEALTH_MEDS);

		if (leaves.length > 0) {
			leaf = leaves[0];
		} else {
			leaf = workspace.getLeaf("tab");
			if (leaf) {
				await leaf.setViewState({
					type: VIEW_TYPE_HEALTH_MEDS,
					active: true,
				});
			}
		}

		if (leaf) {
			workspace.revealLeaf(leaf);
		}
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		if (this.vaultService) {
			this.vaultService.updateSettings(this.settings);
		}
		this.refreshOpenViews();
	}
}
