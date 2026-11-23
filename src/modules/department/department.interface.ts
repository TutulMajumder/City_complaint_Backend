export interface ICreateDepartmentPayload {
	name: string;
	description?: string;
}

export interface IUpdateDepartmentPayload {
	name?: string;
	description?: string;
	isActive?: boolean;
}

export interface IDepartmentFilterOptions {
	searchTerm?: string;
	isActive?: boolean;
}
