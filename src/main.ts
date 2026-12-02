import { ItemView, Plugin, WorkspaceLeaf } from "obsidian";
import { DEFAULT_SETTINGS, HealthMedsSettings } from "./types";

export const VIEW_TYPE_HEALTH_MEDS = "health-meds-dashboard-view";

class HealthMedsDashboardView extends ItemView {
	plugin: HealthMedsPlugin;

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
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass("hm-dashboard");

		const header = container.createDiv({ cls: "hm-header" });
		header.createEl("h2", { text: "Health Meds" });
		header.createEl("p", {
			text: `Foundation verified. Vault folder: ${this.plugin.settings.storageFolder} | Notebook: ${this.plugin.settings.notebookName} | Currency: ${this.plugin.settings.currencySymbol}`,
			cls: "hm-subtitle",
		});
	}

	async onClose(): Promise<void> {
		// Cleanup handled automatically by Obsidian
	}
}

export default class HealthMedsPlugin extends Plugin {
	settings: HealthMedsSettings;

	async onload(): Promise<void> {
		await this.loadSettings();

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
	}
}
