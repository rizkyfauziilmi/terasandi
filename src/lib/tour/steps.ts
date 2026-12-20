export type TourStep = {
  id: string;
  target: string;
  title: string;
  description: string;
  side?: "top" | "right" | "bottom" | "left";
};

const WORKSPACE_STEP: TourStep = {
  id: "workspace",
  target: '[data-tour="workspace-nav"]',
  title: "Your workspace",
  description:
    "My drive, Recent, Shared, Starred, and Trash live here. Use them to move around your files.",
  side: "right",
};

const DASHBOARD_STEP: TourStep = {
  id: "dashboard",
  target: '[data-tour="dashboard"]',
  title: "Admin dashboard",
  description:
    "Manage users, roles, sessions, storage quotas, and server settings from here.",
  side: "right",
};

const STEPS: TourStep[] = [
  WORKSPACE_STEP,
  DASHBOARD_STEP,
  {
    id: "search",
    target: '[data-tour="search"]',
    title: "Find anything",
    description:
      "Search every folder at once. Results show where each file lives.",
    side: "right",
  },
  {
    id: "upload",
    target: '[data-tour="upload"]',
    title: "Add files",
    description:
      "Use Upload, or drop files and folders anywhere on the page. Nested folders keep their structure.",
    side: "bottom",
  },
  {
    id: "contents",
    target: '[data-tour="contents"]',
    title: "Your files",
    description:
      "Open a file to preview it. Select rows to move or trash them, and create folders to stay organized.",
    side: "top",
  },
  {
    id: "storage",
    target: '[data-tour="storage"]',
    title: "Storage quota",
    description:
      "Watch how much space you use before uploading. Admins can change quotas per user.",
    side: "top",
  },
  {
    id: "account",
    target: '[data-tour="user-menu"]',
    title: "Your account",
    description: "Open Settings, replay this tour, or sign out from this menu.",
    side: "bottom",
  },
];

export function tourStepsFor({ isAdmin }: { isAdmin: boolean }): TourStep[] {
  return STEPS.filter((step) => step.id !== "dashboard" || isAdmin);
}
