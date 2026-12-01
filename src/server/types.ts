export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
export type JobStatus = 'Open' | 'In Review' | 'Draft' | 'Closed';
export type CandidateStatus = 'New' | 'In Review' | 'Shortlisted' | 'Rejected';
export type QuestionCategory = 'Technical' | 'Behavioral' | 'Situational' | 'HR' | 'Role-specific' | 'General';
export type QuestionDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  role: string;
  createdAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

export interface JobRecord {
  id: string;
  userId: string;
  title: string;
  department: string;
  location: string;
  employmentType: EmploymentType;
  applicantsCount: number;
  status: JobStatus;
  createdDate: string;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperience: string;
  educationRequirements: string;
  responsibilities: string[];
}

export interface WorkExperience {
  role: string;
  company: string;
  duration: string;
  description: string;
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
}

export interface CandidateRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  location?: string;
  currentRole: string;
  keySkills: string[];
  experienceYears: number;
  education: string;
  educationDetails?: EducationItem[];
  workHistory?: WorkExperience[];
  certifications?: string[];
  associatedJobId?: string;
  associatedJobTitle?: string;
  matchScore: number;
  dateAdded: string;
  status: CandidateStatus;
  summary: string;
  resumeFileName?: string;
  resumeFileSize?: string;
  resumeTextContent?: string;
}

export interface MatchAnalysisRecord {
  id: string;
  userId: string;
  candidateId: string;
  jobId: string;
  candidateName: string;
  jobTitle: string;
  overallScore: number;
  skillsScore: number;
  experienceScore: number;
  educationScore: number;
  matchingSkills: string[];
  missingSkills: string[];
  strengths: string[];
  experienceComparison: {
    required: string;
    candidate: string;
    verdict: 'Met' | 'Exceeded' | 'Partially Met' | 'Under';
  };
  educationComparison: {
    required: string;
    candidate: string;
    verdict: 'Met' | 'Exceeded' | 'Alternative Match';
  };
  missingInfoNotes?: string[];
  suggestedQuestions: string[];
  createdAt: string;
}

export interface InterviewQuestionRecord {
  id: string;
  userId: string;
  number: number;
  role: string;
  relatedJobId?: string;
  text: string;
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  evaluationCriteria: string;
  createdAt: string;
}

export interface ActivityRecord {
  id: string;
  userId: string;
  type: 'job_created' | 'job_updated' | 'resume_uploaded' | 'candidate_shortlisted' | 'matching_analyzed' | 'interviews_generated' | 'feedback_submitted';
  title: string;
  description: string;
  timestamp: string;
  user: string;
}

export interface FeedbackRecord {
  id: string;
  name: string;
  email: string;
  rating: number; // 1 to 5
  message: string;
  userId?: string | null;
  createdAt: string;
}

export interface FeedbackStatsRecord {
  total: number;
  averageRating: number;
  fiveStarCount: number;
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
  recent: FeedbackRecord[];
}
