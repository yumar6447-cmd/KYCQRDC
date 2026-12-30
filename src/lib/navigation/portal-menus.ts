export interface PortalMenuItem {
  label: string;
  href: string;
  description?: string;
}

export const ADMIN_PORTAL_MENU: PortalMenuItem[] = [
  { label: 'Dashboard Overview', href: '/admin' },
  { label: 'News, Media & CMS', href: '/admin/cms' },
  { label: 'Members & Applications', href: '/admin/members' },
  { label: 'Member Interviews', href: '/admin/interviews' },
  { label: 'School Registrations', href: '/admin/schools' },
  { label: 'Executives, Tasks & Reports', href: '/admin/executives' },
  { label: 'Sub-Committees & Chat', href: '/admin/sub-committees' },
  { label: 'Schools, Subjects & Scores', href: '/admin/programs' },
  { label: 'Live Musabaqa Scoreboard', href: '/admin/musabaqa' },
  { label: 'Programs Manager (Archive)', href: '/admin/programs/manage' },
  { label: 'Accounts, Fees & Audit', href: '/admin/accounts' },
  { label: 'External Contributions', href: '/admin/contributions' },
  { label: 'Meetings, Discipline, Q&A & Voting', href: '/admin/governance' },
  { label: 'Settings, Backups & Logs', href: '/admin/settings' },
];

export function getMemberPortalMenu(hasSubCommittee: boolean, isJudge = false, isInterviewPanel = false): PortalMenuItem[] {
  const items: PortalMenuItem[] = [
    { label: 'Dashboard Overview', href: '/member' },
    { label: 'Profile & ID Card', href: '/member/profile' },
    { label: 'Annual Reports', href: '/member/reports' },
    { label: 'My Accounts & Receipts', href: '/member/accounts' },
    { label: 'Meetings & Online Rooms', href: '/member/meetings' },
    { label: 'Requests', href: '/member/requests' },
    { label: 'Q&A Board', href: '/member/qa' },
    { label: 'Elections & Amendments', href: '/member/voting' },
    { label: 'Discipline Record', href: '/member/discipline' },
  ];
  if (hasSubCommittee) {
    items.push({ label: 'Sub-Committees, Reports & Chat', href: '/member/sub-committees' });
  }
  if (isJudge) {
    items.push({ label: 'Musabaqa Judging', href: '/judge' });
  }
  if (isInterviewPanel) {
    items.push({ label: 'Interview Panel', href: '/member/interviews' });
  }
  return items;
}

export function getExecutivePortalMenu(hasSubCommittee: boolean, isJudge = false, isInterviewPanel = false): PortalMenuItem[] {
  const items: PortalMenuItem[] = [
    { label: 'Executive Dashboard', href: '/executive' },
    { label: 'Profile & ID Card', href: '/executive/profile' },
    { label: 'Payments, Fines & Balance', href: '/executive/accounts' },
    { label: 'Meetings & Attendance', href: '/executive/meetings' },
    { label: 'Requests', href: '/executive/requests' },
    { label: 'Q&A Board', href: '/executive/qa' },
    { label: 'Voting & Amendments', href: '/executive/voting' },
    { label: 'Discipline & History', href: '/executive/discipline' },
    { label: 'Student Certificates', href: '/executive/certificates' },
  ];
  if (hasSubCommittee) {
    items.push({ label: 'Sub-Committees, Reports & Chat', href: '/executive/sub-committees' });
  }
  if (isJudge) {
    items.push({ label: 'Musabaqa Judging', href: '/judge' });
  }
  if (isInterviewPanel) {
    items.push({ label: 'Interview Panel', href: '/executive/interviews' });
  }
  return items;
}

export const SCHOOL_PORTAL_MENU: PortalMenuItem[] = [
  { label: 'School Dashboard', href: '/school' },
  { label: 'Programs & Student Registration', href: '/school#programs' },
  { label: 'Registered Students', href: '/school#students' },
  { label: 'Payments & Receipts', href: '/school#payments' },
  { label: 'Published Results & Certificates', href: '/school#results' },
  { label: 'School Profile & Password', href: '/school#profile' },
];
