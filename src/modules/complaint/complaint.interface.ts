export interface ICreateComplaintPayload {
	title: string;
	description: string;
	category: string;
	location: string;
	ward?: string;
	departmentId: string;
	priority?: string;
	imageUrls?: string[];
}

export interface IUpdateComplaintPayload {
	title?: string;
	description?: string;
	category?: string;
	location?: string;
	ward?: string;
	priority?: string;
	imageUrls?: string[];
}

export interface IComplaintFilterOptions {
	searchTerm?: string;
	status?: string;
	priority?: string;
	category?: string;
	departmentId?: string;
	citizenId?: string;
	ward?: string;
}
