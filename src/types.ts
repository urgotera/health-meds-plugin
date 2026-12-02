export type MedStatus = "Active" | "Discontinued";

export interface Medication {
	filePath: string;
	genericName: string;
	brandName: string;
	dosage: string;
	purpose: string;
	unitPrice: number;
	unitType: string;
	status: MedStatus;
	toBuy: boolean;
	buyQuantity: number;
	pendingBatch: string;
	currentBatch: string;
	nextBatch: string;
}

export interface Receipt {
	filePath: string;
	date: string;
	pharmacy: string;
	totalAmount: number;
	medications: string[];
	batchNumbers: string[];
	imageLink: string;
}

export interface DoctorVisit {
	filePath: string;
	date: string;
	doctor: string;
	facility: string;
	diagnosis: string;
	medications: string[];
}

export interface HealthMedsSettings {
	storageFolder: string;
	notebookName: string;
	currencySymbol: string;
	shoppingListFilename: string;
}

export const DEFAULT_SETTINGS: HealthMedsSettings = {
	storageFolder: "sync/90_Assets",
	notebookName: "HealthMeds",
	currencySymbol: "₱",
	shoppingListFilename: "Meds to Buy.md",
};
