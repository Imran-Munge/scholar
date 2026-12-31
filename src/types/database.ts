export type UserRole = 'student' | 'mentor' | 'topper' | 'admin';
export type SessionType =
  | 'lecture'
  | 'live_session'
  | 'mentorship'
  | 'topper_session'
  | 'mentor_session'
  | 'guidance_session';
export type SessionStatus = 'upcoming' | 'live' | 'recorded' | 'completed';
export type ExamType = 'previous_year' | 'midterm' | 'endterm' | 'unit_paper' | 'model_paper';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type RepeatedPriority = 'extremely_repeated' | 'frequently_asked' | 'recently_asked';
export type ExamImportance = 'essential' | 'high' | 'moderate';
export type WorkMode = 'remote' | 'onsite' | 'hybrid';
export type HackathonMode = 'online' | 'offline' | 'hybrid';
export type ProjectStatus = 'idea' | 'in_progress' | 'completed';
export type RequestStatus = 'pending' | 'accepted' | 'rejected';
export type VerificationStatus = 'pending' | 'approved' | 'rejected';
export type PostType = 'discussion' | 'question' | 'resource' | 'announcement';
export type ResourceType = 'book' | 'cheatsheet' | 'syllabus' | 'tool';
export type ReportStatus = 'open' | 'reviewed' | 'resolved';

export interface Board {
  id: string;
  name: string;
  code: string;
  state: string | null;
  country: string;
  is_active: boolean;
  created_at: string;
}

export interface College {
  id: string;
  board_id: string | null;
  code: string | null;
  name: string;
  short_name: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  type: string | null;
  website_url: string | null;
  is_active: boolean;
  created_at: string;
  boards?: Board | null;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  short_name: string | null;
  category: string | null;
  degree_type: string;
  is_active: boolean;
  created_at: string;
}

export interface CollegeCourse {
  id: string;
  college_id: string;
  course_id: string;
  duration_years: number;
  is_active: boolean;
  created_at: string;
  colleges?: College | null;
  branches?: Branch | null;
}

export interface DiplomaYear {
  id: string;
  name: string;
  year_number: number;
  duration_label: string;
  is_lateral_entry: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Semester {
  id: string;
  year_id: string | null;
  number: number;
  semester_number: number | null;
  label: string;
  name: string | null;
  is_active: boolean;
  created_at: string;
  diploma_years?: DiplomaYear | null;
}

export interface Profile {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: UserRole;
  board_id: string | null;
  college_id: string | null;
  course_id: string | null;
  branch_id: string | null;
  year_id: string | null;
  semester_id: string | null;
  headline: string | null;
  bio: string | null;
  avatar_path: string | null;
  avatar_url: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  points: number;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
  boards?: Board | null;
  colleges?: College | null;
  branches?: Branch | null;
  diploma_years?: DiplomaYear | null;
  semesters?: Semester | null;
}

export interface StudentReview {
  id: string;
  author_id: string;
  rating: number;
  review_text: string;
  public_email: string | null;
  display_name: string;
  avatar_url: string | null;
  academic_year: string | null;
  department: string | null;
  college_name: string | null;
  created_at: string;
}

export interface Subject {
  id: string;
  board_id: string | null;
  branch_id: string | null;
  semester_id: string | null;
  name: string;
  code: string;
  credits: number;
  assessment_type?: 'theory' | 'practical' | 'theory_practical' | 'self_learning' | null;
  scheme?: string;
  abbreviation?: string | null;
  course_category?: string | null;
  is_elective?: boolean;
  elective_group?: string | null;
  is_active: boolean;
  created_at: string;
  boards?: Board | null;
  branches?: Branch | null;
  semesters?: Semester | null;
}

export interface Note {
  id: string;
  title: string;
  description: string | null;
  college_id: string | null;
  board_id: string | null;
  subject_id: string | null;
  branch_id: string | null;
  semester_id: string | null;
  author_id: string;
  unit_number: number | null;
  topic: string | null;
  note_type: 'theory' | 'practical';
  file_path: string;
  file_url: string;
  file_name: string;
  file_size: number | null;
  file_provider?: 'supabase' | 'backblaze';
  file_object_key?: string | null;
  storage_file_id?: string | null;
  is_verified: boolean;
  is_topper_recommended: boolean;
  useful_count: number;
  downloads_count: number;
  created_at: string;
  updated_at: string;
  colleges?: College | null;
  boards?: Board | null;
  branches?: Branch | null;
  semesters?: Semester | null;
  subjects?: Subject | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'role' | 'is_verified'> | null;
}

export interface LearningBookmark {
  id: string;
  user_id: string;
  target_type: 'note' | 'question_paper' | 'unit_paper';
  target_id: string;
  created_at: string;
}

export interface Session {
  id: string;
  title: string;
  description: string | null;
  host_id: string;
  instructor_name: string | null;
  session_type: SessionType;
  subject_id: string | null;
  branch_id: string | null;
  semester_id: string | null;
  scheduled_at: string;
  session_date: string | null;
  start_time: string | null;
  end_time: string | null;
  duration_minutes: number;
  meeting_url: string | null;
  google_classroom_url: string | null;
  video_url: string | null;
  is_published: boolean;
  status: SessionStatus;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'role' | 'headline'> | null;
  subjects?: Subject | null;
  branches?: Branch | null;
  semesters?: Semester | null;
}

export interface QuestionPaper {
  id: string;
  title: string;
  college_id: string | null;
  board_id: string | null;
  subject_id: string | null;
  branch_id: string | null;
  semester_id: string | null;
  unit_number: number | null;
  exam_year: number;
  exam_session: string | null;
  exam_type: ExamType;
  file_path: string;
  file_url: string;
  file_name: string;
  file_provider?: 'supabase' | 'backblaze';
  file_object_key?: string | null;
  storage_file_id?: string | null;
  uploaded_by: string;
  is_verified: boolean;
  downloads_count: number;
  created_at: string;
  colleges?: College | null;
  boards?: Board | null;
  branches?: Branch | null;
  semesters?: Semester | null;
  subjects?: Subject | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'username'> | null;
}

export interface UnitPaper {
  id: string;
  title: string;
  college_id: string | null;
  board_id: string | null;
  subject_id: string | null;
  branch_id: string | null;
  semester_id: string | null;
  unit_number: number;
  file_path: string;
  file_url: string;
  file_name: string;
  file_provider?: 'supabase' | 'backblaze';
  file_object_key?: string | null;
  storage_file_id?: string | null;
  uploaded_by: string;
  downloads_count: number;
  created_at: string;
  colleges?: College | null;
  boards?: Board | null;
  branches?: Branch | null;
  semesters?: Semester | null;
  subjects?: Subject | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'username'> | null;
}

export interface RepeatedQuestion {
  id: string;
  subject_id: string | null;
  unit_number: number | null;
  question_text: string;
  answer_summary: string | null;
  frequency_count: number;
  years_asked: string[];
  exam_type: ExamType;
  priority: RepeatedPriority;
  added_by: string;
  created_at: string;
  subjects?: Subject | null;
}

export interface ImportantQuestion {
  id: string;
  subject_id: string | null;
  unit_number: number | null;
  question_text: string;
  marks_weightage: number;
  difficulty: DifficultyLevel;
  exam_importance: ExamImportance;
  solution_notes: string | null;
  reference_url: string | null;
  is_approved: boolean;
  approved_by: string | null;
  added_by: string;
  created_at: string;
  subjects?: Subject | null;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'role' | 'is_verified'> | null;
}

export interface Internship {
  id: string;
  title: string;
  company: string;
  location: string;
  stipend: string | null;
  duration: string | null;
  mode: WorkMode;
  apply_url: string;
  deadline: string | null;
  description: string | null;
  posted_by: string;
  is_active: boolean;
  created_at: string;
}

export interface Hackathon {
  id: string;
  title: string;
  organizer: string;
  mode: HackathonMode;
  prize_pool: string | null;
  start_date: string;
  end_date: string;
  registration_deadline: string | null;
  registration_url: string;
  description: string | null;
  posted_by: string;
  is_active: boolean;
  created_at: string;
}

export interface Project {
  id: string;
  title: string;
  tagline: string;
  description: string;
  tech_stack: string[];
  repo_url: string | null;
  live_url: string | null;
  image_path: string | null;
  image_url: string | null;
  owner_id: string;
  looking_for_teammates: boolean;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'role'> | null;
}

export interface Team {
  id: string;
  project_id: string | null;
  name: string;
  description: string;
  lead_id: string;
  max_members: number;
  roles_needed: string[];
  is_open: boolean;
  created_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username'> | null;
  projects?: Pick<Project, 'id' | 'title'> | null;
}

export interface TeamJoinRequest {
  id: string;
  team_id: string;
  requester_id: string;
  role_applied: string;
  message: string | null;
  status: RequestStatus;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'headline'> | null;
  teams?: Pick<Team, 'id' | 'name' | 'lead_id'> | null;
}

export interface Community {
  id: string;
  name: string;
  description: string;
  college_id: string | null;
  whatsapp_link: string;
  created_by: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  colleges?: College | null;
}

export interface CommunityPost {
  id: string;
  community_id: string | null;
  author_id: string;
  title: string;
  content: string;
  post_type: PostType;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'role' | 'avatar_url'> | null;
  communities?: Pick<Community, 'id' | 'name'> | null;
}

export interface CommunityComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'role'> | null;
}

export interface Conversation {
  id: string;
  participant_one_id: string;
  participant_two_id: string;
  last_message_at: string;
  created_at: string;
  participant_one?: Pick<Profile, 'id' | 'name' | 'username' | 'role' | 'avatar_url'> | null;
  participant_two?: Pick<Profile, 'id' | 'name' | 'username' | 'role' | 'avatar_url'> | null;
}

export interface MessageHide {
  message_id: string;
  conversation_id: string;
  user_id: string;
  hidden_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  message_type?: 'text' | 'image' | 'gif';
  attachment_path?: string | null;
  attachment_url?: string | null;
  attachment_provider?: 'klipy' | null;
  attachment_slug?: string | null;
  attachment_mime_type?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
  is_deleted?: boolean;
  deleted_at?: string | null;
  deleted_by?: string | null;
  reply_to_message_id?: string | null;
  forwarded_from_message_id?: string | null;
  created_at: string;
}

export interface Quiz {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  created_by: string;
  duration_minutes: number;
  total_marks: number;
  is_published: boolean;
  created_at: string;
  subjects?: Subject | null;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
  marks: number;
  order_index: number;
  created_at: string;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  user_id: string;
  answers: Record<string, number>;
  score: number;
  total_marks: number;
  completed_at: string;
  created_at: string;
  quizzes?: Pick<Quiz, 'id' | 'title'> | null;
}

export interface Achievement {
  id: string;
  user_id: string;
  title: string;
  issuer_or_event: string;
  description: string | null;
  achieved_on: string | null;
  proof_url: string | null;
  created_at: string;
}

export interface Certificate {
  id: string;
  user_id: string;
  title: string;
  issuing_organization: string;
  issued_on: string | null;
  credential_id: string | null;
  file_path: string;
  file_url: string;
  created_at: string;
}

export interface VerificationRequest {
  id: string;
  user_id: string;
  requested_role: 'mentor' | 'topper';
  proof_file_path: string;
  proof_file_url: string;
  notes: string | null;
  status: VerificationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  profiles?: Pick<Profile, 'id' | 'name' | 'username' | 'email' | 'role'> | null;
}

export interface Badge {
  id: string;
  name: string;
  slug: string;
  description: string;
  criteria: string;
  points_reward: number;
  created_at: string;
}

export interface UserBadge {
  id: string;
  user_id: string;
  badge_id: string;
  awarded_at: string;
  badges?: Badge | null;
}

export interface Resource {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  resource_type: ResourceType;
  file_path: string | null;
  file_url: string | null;
  external_url: string | null;
  uploaded_by: string;
  created_at: string;
  subjects?: Subject | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  target_college_id: string | null;
  author_id: string;
  is_pinned: boolean;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  link_path: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: ReportStatus;
  created_at: string;
}

export interface Block {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}
