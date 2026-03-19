export interface Subject {
  titre: string;
  url: string;
  date: string;
  duree?: string;
}

export interface Conducteur {
  dates: string[]; // ISO date strings sorted chronologically
  subjectsByDate: Record<string, Subject[]>;
}
