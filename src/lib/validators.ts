import { z } from 'zod';

export const ALLOWED_LEARNING_FILE_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/webp',
];

export const ALLOWED_LEARNING_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
];

export const MAX_LEARNING_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export function validateLearningFile(file: File | null): string | null {
  if (!file) return 'Please select a PDF, document, or image file.';
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_LEARNING_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasAllowedMime =
    !file.type || ALLOWED_LEARNING_FILE_TYPES.includes(file.type.toLowerCase());
  if (!hasAllowedExt || !hasAllowedMime) {
    return 'Unsupported file type. Allowed: PDF, DOC, DOCX, PPT, PPTX, PNG, JPG, WEBP.';
  }
  if (file.size > MAX_LEARNING_FILE_SIZE_BYTES) {
    return 'File exceeds the 15 MB upload limit.';
  }
  if (file.size === 0) {
    return 'Selected file is empty.';
  }
  return null;
}

export function isAtLeast18(dateValue: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return false;
  const [year, month, day] = dateValue.split('-').map(Number);
  const birthDate = new Date(year, month - 1, day);
  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) return false;
  const today = new Date();
  const eighteenthBirthday = new Date(
    birthDate.getFullYear() + 18,
    birthDate.getMonth(),
    birthDate.getDate(),
  );
  return eighteenthBirthday <= today;
}

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers, or underscores only'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  date_of_birth: z
    .string()
    .min(1, 'Enter your date of birth')
    .refine(isAtLeast18, 'Backbench is only available to people aged 18 or older.'),
  board_id: z.string().optional().or(z.literal('')),
  college_id: z.string().min(1, 'Select your college'),
  course_id: z.string().min(1, 'Select your course / department'),
  year_id: z.string().min(1, 'Select your academic year'),
  semester_id: z.string().min(1, 'Select your semester'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z
  .object({
    code: z.string().trim().min(1, 'Enter the code sent to your email'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9_]+$/, 'Lowercase letters, numbers, and underscores only'),
  headline: z.string().trim().max(120).optional().or(z.literal('')),
  bio: z.string().trim().max(500).optional().or(z.literal('')),
  board_id: z.string().optional().or(z.literal('')),
  college_id: z.string().optional().or(z.literal('')),
  course_id: z.string().optional().or(z.literal('')),
  year_id: z.string().optional().or(z.literal('')),
  semester_id: z.string().optional().or(z.literal('')),
  github_url: z.string().trim().url('Enter a valid URL').optional().or(z.literal('')),
  linkedin_url: z.string().trim().url('Enter a valid URL').optional().or(z.literal('')),
  portfolio_url: z.string().trim().url('Enter a valid URL').optional().or(z.literal('')),
});

export const studentReviewSchema = z
  .object({
    rating: z.number().int().min(1, 'Choose a rating').max(5),
    review_text: z.string().trim().min(10, 'Share at least 10 characters').max(1200),
    identity_consent: z.boolean().refine((value) => value, 'Consent is required to publish profile details'),
    show_email: z.boolean(),
    public_email: z.string().trim().email('A valid account email is required').max(254).or(z.literal('')),
  })
  .refine((values) => !values.show_email || values.public_email.length > 0, {
    message: 'A valid account email is required to show your email publicly',
    path: ['public_email'],
  });

export const noteSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  description: z.string().trim().max(800).optional().or(z.literal('')),
  college_id: z.string().optional().or(z.literal('')),
  board_id: z.string().optional().or(z.literal('')),
  branch_id: z.string().optional().or(z.literal('')),
  semester_id: z.string().optional().or(z.literal('')),
  subject_id: z.string().min(1, 'Select a subject'),
  note_type: z.enum(['theory', 'practical']),
  unit_number: z.coerce.number().int().min(1).max(10).optional().or(z.literal('')),
  topic: z.string().trim().max(120).optional().or(z.literal('')),
});

export const questionPaperSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(140),
  college_id: z.string().optional().or(z.literal('')),
  board_id: z.string().optional().or(z.literal('')),
  branch_id: z.string().optional().or(z.literal('')),
  semester_id: z.string().optional().or(z.literal('')),
  subject_id: z.string().min(1, 'Select a subject'),
  unit_number: z.coerce.number().int().min(1).max(10).optional().or(z.literal('')),
  exam_year: z.coerce.number().int().min(1995).max(2030),
  exam_session: z.string().trim().max(60).optional().or(z.literal('')),
  exam_type: z.enum(['previous_year', 'midterm', 'endterm', 'unit_paper', 'model_paper']),
});

export const unitPaperSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(140),
  college_id: z.string().optional().or(z.literal('')),
  board_id: z.string().optional().or(z.literal('')),
  branch_id: z.string().optional().or(z.literal('')),
  semester_id: z.string().optional().or(z.literal('')),
  subject_id: z.string().min(1, 'Select a subject'),
  unit_number: z.coerce.number().int().min(1).max(10),
});

export const repeatedQuestionSchema = z.object({
  subject_id: z.string().min(1, 'Select a subject'),
  unit_number: z.coerce.number().int().min(1).max(10),
  question_text: z.string().trim().min(10, 'Question text is required'),
  answer_summary: z.string().trim().optional().or(z.literal('')),
  frequency_count: z.coerce.number().int().min(1).max(50),
  years_asked: z.string().trim().min(2, 'Enter years separated by commas'),
  exam_type: z.enum(['previous_year', 'midterm', 'endterm', 'unit_paper', 'model_paper']),
  priority: z.enum(['extremely_repeated', 'frequently_asked', 'recently_asked']),
});

export const importantQuestionSchema = z.object({
  subject_id: z.string().min(1, 'Select a subject'),
  unit_number: z.coerce.number().int().min(1).max(10),
  question_text: z.string().trim().min(10, 'Question text is required'),
  marks_weightage: z.coerce.number().int().min(1).max(100),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  exam_importance: z.enum(['essential', 'high', 'moderate']),
  solution_notes: z.string().trim().optional().or(z.literal('')),
  reference_url: z.string().trim().url('Enter a valid reference URL').optional().or(z.literal('')),
});

export const sessionSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(140),
  description: z.string().trim().max(800).optional().or(z.literal('')),
  instructor_name: z.string().trim().min(2, 'Instructor name is required').max(100),
  session_type: z.enum([
    'lecture',
    'live_session',
    'topper_session',
    'mentor_session',
    'guidance_session',
    'mentorship',
  ]),
  branch_id: z.string().optional().or(z.literal('')),
  semester_id: z.string().optional().or(z.literal('')),
  subject_id: z.string().optional().or(z.literal('')),
  session_date: z.string().min(1, 'Session date is required'),
  start_time: z.string().min(1, 'Start time is required'),
  end_time: z.string().min(1, 'End time is required'),
  meeting_url: z
    .string()
    .trim()
    .url('Valid Google Meet URL required')
    .optional()
    .or(z.literal('')),
  google_classroom_url: z
    .string()
    .trim()
    .url('Valid Google Classroom URL required')
    .optional()
    .or(z.literal('')),
  status: z.enum(['upcoming', 'live', 'completed']),
  is_published: z.boolean().default(true),
});

export const communitySchema = z.object({
  name: z.string().trim().min(3, 'Community name required').max(100),
  description: z.string().trim().min(10, 'Description required').max(400),
  college_id: z.string().optional().or(z.literal('')),
  whatsapp_link: z
    .string()
    .trim()
    .url('Valid WhatsApp invite link required')
    .refine((val) => val.includes('chat.whatsapp.com') || val.includes('wa.me'), {
      message: 'Must be a valid WhatsApp group invite link (chat.whatsapp.com or wa.me)',
    }),
});

export const postSchema = z.object({
  title: z.string().trim().min(3, 'Title required').max(160),
  content: z.string().trim().min(10, 'Content required').max(3000),
  post_type: z.enum(['discussion', 'question', 'resource', 'announcement']),
  community_id: z.string().optional().or(z.literal('')),
});

export const internshipSchema = z.object({
  title: z.string().trim().min(3).max(120),
  company: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(100),
  stipend: z.string().trim().optional().or(z.literal('')),
  duration: z.string().trim().optional().or(z.literal('')),
  mode: z.enum(['remote', 'onsite', 'hybrid']),
  apply_url: z.string().trim().url('Enter a valid application URL'),
  deadline: z.string().optional().or(z.literal('')),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
});

export const hackathonSchema = z.object({
  title: z.string().trim().min(3).max(120),
  organizer: z.string().trim().min(2).max(100),
  mode: z.enum(['online', 'offline', 'hybrid']),
  prize_pool: z.string().trim().optional().or(z.literal('')),
  start_date: z.string().min(1, 'Start date required'),
  end_date: z.string().min(1, 'End date required'),
  registration_deadline: z.string().optional().or(z.literal('')),
  registration_url: z.string().trim().url('Enter a valid registration URL'),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
});

export const projectSchema = z.object({
  title: z.string().trim().min(3).max(120),
  tagline: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(2000),
  tech_stack: z.string().trim().min(2, 'Enter comma-separated technologies'),
  repo_url: z.string().trim().url('Valid URL required').optional().or(z.literal('')),
  live_url: z.string().trim().url('Valid URL required').optional().or(z.literal('')),
  looking_for_teammates: z.boolean().default(false),
  status: z.enum(['idea', 'in_progress', 'completed']),
});

export const teamSchema = z.object({
  name: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(800),
  project_id: z.string().optional().or(z.literal('')),
  max_members: z.coerce.number().int().min(2).max(20),
  roles_needed: z.string().trim().min(2, 'List roles separated by commas'),
});

export const achievementSchema = z.object({
  title: z.string().trim().min(3).max(140),
  issuer_or_event: z.string().trim().min(2).max(120),
  description: z.string().trim().max(600).optional().or(z.literal('')),
  achieved_on: z.string().optional().or(z.literal('')),
  proof_url: z.string().trim().url('Valid URL required').optional().or(z.literal('')),
});

export const certificateSchema = z.object({
  title: z.string().trim().min(3).max(140),
  issuing_organization: z.string().trim().min(2).max(120),
  issued_on: z.string().optional().or(z.literal('')),
  credential_id: z.string().trim().max(80).optional().or(z.literal('')),
});

export const verificationSchema = z.object({
  requested_role: z.enum(['mentor', 'topper']),
  notes: z.string().trim().min(10, 'Provide brief verification context').max(600),
});
