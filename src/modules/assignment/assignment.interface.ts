export interface ICreateAssignmentPayload {
	complaintId: string;
	staffId: string;
	note?: string;
}

export interface IUpdateAssignmentStatusPayload {
	status: string;
	note?: string;
}
