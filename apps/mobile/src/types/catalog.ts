export type CatalogStatus = "ACTIVE" | "INACTIVE";

export type CatalogSection = {
  id: string;
  name: string;
  status: CatalogStatus;
  classId?: string;
  className?: string;
  classStatus?: string;
};

export type CatalogClass = {
  id: string;
  name: string;
  status: CatalogStatus;
  sectionCount: number;
  sections: CatalogSection[];
};
