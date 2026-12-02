import { App, PluginSettingTab, Setting } from "obsidian";
import type HealthMedsPlugin from "./main";

export class HealthMedsSettingTab extends PluginSettingTab {
	plugin: HealthMedsPlugin;

	constructor(app: App, plugin: HealthMedsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl("h2", { text: "Health Meds Settings" });

		new Setting(containerEl)
			.setName("Vault storage folder")
			.setDesc("Physical folder where medication, receipt, and visit notes are stored.")
			.addText((text) =>
				text
					.setPlaceholder("sync/90_Assets")
					.setValue(this.plugin.settings.storageFolder)
					.onChange(async (value) => {
						this.plugin.settings.storageFolder = value.trim() || "sync/90_Assets";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Notebook property value")
			.setDesc("Value matched in the 'Notebook' YAML property (virtual folder).")
			.addText((text) =>
				text
					.setPlaceholder("HealthMeds")
					.setValue(this.plugin.settings.notebookName)
					.onChange(async (value) => {
						this.plugin.settings.notebookName = value.trim() || "HealthMeds";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Currency symbol")
			.setDesc("Symbol displayed for unit prices and pharmacy totals.")
			.addText((text) =>
				text
					.setPlaceholder("₱")
					.setValue(this.plugin.settings.currencySymbol)
					.onChange(async (value) => {
						this.plugin.settings.currencySymbol = value.trim() || "₱";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Pharmacist shopping list filename")
			.setDesc("Auto-generated note inside your storage folder for pharmacy counter viewing.")
			.addText((text) =>
				text
					.setPlaceholder("Meds to Buy.md")
					.setValue(this.plugin.settings.shoppingListFilename)
					.onChange(async (value) => {
						this.plugin.settings.shoppingListFilename = value.trim() || "Meds to Buy.md";
						await this.plugin.saveSettings();
					})
			);
	}
}
