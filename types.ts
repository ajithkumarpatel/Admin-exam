import { Timestamp } from 'firebase/firestore';

export interface Exam {
  id: string;
  examTitle: string;
  description: string;
  duration: number;
  dateTime: Timestamp;
  maxMarks: number;
  totalQuestions: number;
  examCode: string;
}

export interface Question {
  id?: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer?: 'A' | 'B' | 'C' | 'D';
  category: string;
  marks: number;
}

export interface StudentResult {
  id: string;
  name: string;
  email: string;
  seatNumber: string;
  score: number;
  total: number;
  submittedAt: Timestamp;
}