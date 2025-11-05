// Import the functions you need from the SDKs you need
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';

import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  getDocs, 
  doc, 
  getDoc,
  updateDoc, 
  deleteDoc, 
  writeBatch,
  Timestamp,
  query,
  orderBy,
  runTransaction,
  where
} from "firebase/firestore";
import type { User } from 'firebase/auth';
import type { Question, StudentResult } from '../types';
import { normalizeCorrectAnswer } from '../lib/utils';
import type { ParsedAnswer } from '../lib/utils';


// Your web app's Firebase configuration
// NOTE FOR DEPLOYMENT: For a real deployment on Vercel, these keys should be
// stored in Environment Variables, not hardcoded. This setup is for this specific
// development environment to function correctly.
const firebaseConfig = {
  apiKey: "AIzaSyCm1LK3KjBhiBxK_F07LsWnmq_XEFVFUN0",
  authDomain: "myapp-b5911.firebaseapp.com",
  projectId: "myapp-b5911",
  storageBucket: "myapp-b5911.appspot.com",
  messagingSenderId: "134317583346",
  appId: "1:134317583346:web:c603247bc456dabef9596b"
};


// FIX: Use the compat library for initialization to support environments with older Firebase SDKs,
// while still bridging to the v9 modular API for the rest of the app.
let app;
if (firebase.apps.length === 0) {
  app = firebase.initializeApp(firebaseConfig);
} else {
  app = firebase.app();
}

export const auth = getAuth(app);
export const db = getFirestore(app);

// Re-export auth methods and types for convenience
export { signInWithEmailAndPassword, signOut, onAuthStateChanged };
export type { User };


// Helper function to generate a unique exam code
const generateExamCode = async (): Promise<string> => {
    console.log("[DB] ℹ️ Generating new exam code...");
    const examsRef = collection(db, "exams");
    const snapshot = await getDocs(examsRef);
    const count = snapshot.size;
    const newCode = `EXAM${String(count + 1).padStart(3, '0')}`;
    console.log(`[DB] ✅ New exam code generated: ${newCode}`);
    return newCode;
}

// --- Exam Management ---

export const getExams = async (): Promise<any[]> => {
  console.log("[DB] 🚀 Fetching all exams...");
  const examsCol = collection(db, 'exams');
  const q = query(examsCol, orderBy('dateTime', 'desc'));
  const examSnapshot = await getDocs(q);
  const exams = examSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  console.log(`[DB] ✅ Fetched ${exams.length} exams.`);
  return exams;
};

export const addExam = async (examData: Omit<any, 'id' | 'examCode' | 'maxMarks' | 'totalQuestions'>): Promise<void> => {
    console.log('[DB] 💾 Creating new exam...', examData);
    const examCode = await generateExamCode();
    await addDoc(collection(db, 'exams'), { 
      ...examData, 
      examCode, 
      totalQuestions: 0,
      maxMarks: 0
    });
    console.log(`[DB] ✅ Exam "${examData.examTitle}" created successfully.`);
};

export const updateExam = async (examId: string, examData: Partial<any>): Promise<void> => {
    console.log(`[DB] 💾 Updating exam ${examId}...`, examData);
    const examDoc = doc(db, 'exams', examId);
    await updateDoc(examDoc, examData);
    console.log(`[DB] ✅ Exam ${examId} updated successfully.`);
};

export const deleteExam = async (examId: string): Promise<void> => {
    console.log(`[DB] 🧩 Deleting Exam: ${examId}`);
    try {
        // --- Step 1: Delete all questions in the 'questions' subcollection ---
        const questionsColRef = collection(db, 'exams', examId, 'questions');
        const questionsSnapshot = await getDocs(questionsColRef);
        if (questionsSnapshot.size > 0) {
            console.log(`[DB] 🗑️ Found ${questionsSnapshot.size} questions to delete...`);
            const questionsBatch = writeBatch(db);
            questionsSnapshot.forEach(doc => {
                questionsBatch.delete(doc.ref);
            });
            await questionsBatch.commit();
            console.log(`[DB] ✅ Questions subcollection deleted.`);
        } else {
            console.log(`[DB] ℹ️ No questions found to delete.`);
        }

        // --- Step 2: Delete all results in the 'results' subcollection ---
        const resultsColRef = collection(db, 'exams', examId, 'results');
        const resultsSnapshot = await getDocs(resultsColRef);
        if (resultsSnapshot.size > 0) {
            console.log(`[DB] 🗑️ Found ${resultsSnapshot.size} results to delete...`);
            const resultsBatch = writeBatch(db);
            resultsSnapshot.forEach(doc => {
                resultsBatch.delete(doc.ref);
            });
            await resultsBatch.commit();
            console.log(`[DB] ✅ Results subcollection deleted.`);
        } else {
             console.log(`[DB] ℹ️ No results found to delete.`);
        }

        // --- Step 3: Delete the main exam document ---
        const examDocRef = doc(db, 'exams', examId);
        await deleteDoc(examDocRef);
        console.log(`[DB] ✅ Main exam document removed from Firestore.`);
        
    } catch (error) {
        console.error(`[DB] ❌ Failed to delete exam ${examId}:`, error);
        // Re-throw the error so the UI layer can catch it and show an alert.
        throw error;
    }
};


// --- Question Management ---

export const addSingleQuestion = async (examId: string, question: Omit<Question, 'id'>): Promise<void> => {
    console.log(`[DB] 🚀 Adding single question to exam ${examId}...`);
    const examDocRef = doc(db, 'exams', examId);
    const questionsColRef = collection(examDocRef, 'questions');

    await runTransaction(db, async (transaction) => {
        const examDoc = await transaction.get(examDocRef);
        if (!examDoc.exists()) {
            throw "Exam document does not exist!";
        }
        
        // Use the same robust validation as the CSV parser
        const formattedQuestion = {
            ...question,
            marks: typeof question.marks === 'number' && !isNaN(question.marks) ? question.marks : 1,
        };
        transaction.set(doc(questionsColRef), formattedQuestion);

        const currentTotal = examDoc.data().totalQuestions || 0;
        const currentMarks = examDoc.data().maxMarks || 0;
        const newTotal = currentTotal + 1;
        const newMarksTotal = currentMarks + formattedQuestion.marks;

        transaction.update(examDocRef, { totalQuestions: newTotal, maxMarks: newMarksTotal });
    });
    console.log("✅ Question added successfully to Firestore:", question.questionText);
};


export const addQuestionsInBatch = async (examId: string, questions: Omit<Question, 'id'>[]): Promise<void> => {
    console.log(`[DB] 🚀 Adding ${questions.length} questions in batch to exam ${examId}...`);
    const examDocRef = doc(db, 'exams', examId);

    await runTransaction(db, async (transaction) => {
        const examDoc = await transaction.get(examDocRef);
        if (!examDoc.exists()) {
            throw "Exam document does not exist!";
        }
        
        const questionsColRef = collection(db, 'exams', examId, 'questions');
        let totalMarksToAdd = 0;

        questions.forEach(question => {
            const newQuestionDocRef = doc(questionsColRef);
            totalMarksToAdd += question.marks;
            transaction.set(newQuestionDocRef, question);
        });
        
        console.log(`[DB] ℹ️ ${questions.length} questions prepared for Firestore batch transaction.`);

        const currentQuestionCount = examDoc.data().totalQuestions || 0;
        const currentMaxMarks = examDoc.data().maxMarks || 0;
        const newTotal = currentQuestionCount + questions.length;
        const newMaxMarks = currentMaxMarks + totalMarksToAdd;
        transaction.update(examDocRef, { totalQuestions: newTotal, maxMarks: newMaxMarks });
    });
    console.log(`[DB] ✅ Firestore batch transaction for ${questions.length} questions successful.`);
};

export const addQuestionsOnlyBatch = async (examId: string, questions: Omit<Question, 'id' | 'correctAnswer'>[]): Promise<void> => {
    console.log(`[DB] 🚀 Adding ${questions.length} questions (without answers) in batch to exam ${examId}...`);
    const examDocRef = doc(db, 'exams', examId);

    await runTransaction(db, async (transaction) => {
        const examDoc = await transaction.get(examDocRef);
        if (!examDoc.exists()) throw "Exam does not exist!";

        const questionsColRef = collection(db, 'exams', examId, 'questions');
        let newMarks = 0;
        questions.forEach(q => {
            newMarks += q.marks;
            const newDocRef = doc(questionsColRef);
            transaction.set(newDocRef, q);
        });

        const currentQuestions = examDoc.data().totalQuestions || 0;
        const currentMarks = examDoc.data().maxMarks || 0;
        transaction.update(examDocRef, {
            totalQuestions: currentQuestions + questions.length,
            maxMarks: currentMarks + newMarks
        });
        console.log(`[DB] ✅ Transaction prepared for ${questions.length} questions. Total marks to add: ${newMarks}`);
    });
    console.log(`[DB] ✅ Firestore batch transaction successful.`);
};

export const updateAnswersBatch = async (examId: string, answers: ParsedAnswer[]): Promise<{ successCount: number, notFound: string[] }> => {
    console.log(`[DB] 🚀 Matching and updating ${answers.length} answers for exam ${examId}...`);
    const questionsRef = collection(db, 'exams', examId, 'questions');
    const questionsSnap = await getDocs(questionsRef);
    
    const questionsMap = new Map<string, string>(); // Map<questionText, questionDocId>
    questionsSnap.docs.forEach(doc => {
        questionsMap.set(doc.data().questionText.trim(), doc.id);
    });
    console.log(`[DB] ℹ️ Found ${questionsMap.size} existing questions to match against.`);

    const batch = writeBatch(db);
    let successCount = 0;
    const notFound: string[] = [];

    for (const answer of answers) {
        const questionText = answer.questionText.trim();
        const questionId = questionsMap.get(questionText);
        if (questionId) {
            const docRef = doc(db, 'exams', examId, 'questions', questionId);
            batch.update(docRef, { correctAnswer: answer.correctAnswer });
            successCount++;
            console.log(`[DB] 🧩 Matching question: "${questionText.substring(0,30)}..." → CorrectAnswer = ${answer.correctAnswer} ✅`);
        } else {
            notFound.push(answer.questionText);
            console.warn(`[DB] ⚠️ Question not found: "${questionText.substring(0,30)}..."`);
        }
    }

    await batch.commit();
    console.log(`[DB] ✅ Batch commit successful. ${successCount} answers updated.`);
    return { successCount, notFound };
};


export const getQuestionsForExam = async (examId: string): Promise<Question[]> => {
    console.log(`[DB] 🚀 Fetching questions for exam ${examId}...`);
    const questionsCol = collection(db, 'exams', examId, 'questions');
    const questionSnapshot = await getDocs(questionsCol);
    const questions = questionSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Question));
    console.log(`[DB] ✅ Fetched ${questions.length} questions for exam ${examId}.`);
    return questions;
};

// --- New Verification Function ---
export const verifyAndFixQuestions = async (examId: string): Promise<{ total: number; fixed: number; }> => {
    console.log(`[DB] 🔍 Verifying and fixing questions for exam ${examId}...`);
    const questionsRef = collection(db, 'exams', examId, 'questions');
    const questionsSnap = await getDocs(questionsRef);
    
    if (questionsSnap.empty) {
        console.log(`[DB] ℹ️ No questions found to verify.`);
        return { total: 0, fixed: 0 };
    }

    const batch = writeBatch(db);
    let fixedCount = 0;

    for (const docSnap of questionsSnap.docs) {
        const question = docSnap.data() as Question;
        let needsUpdate = false;
        const updates: Partial<Question> = {};

        // 1. Verify and fix `marks`
        if (typeof question.marks !== 'number' || isNaN(question.marks) || question.marks <= 0) {
            updates.marks = 1;
            needsUpdate = true;
            console.warn(`[DB] ⚠️ Fixing marks for question: "${question.questionText.substring(0, 30)}..."`);
        }
        
        // 2. Verify and fix `correctAnswer`
        const normalizedAnswer = normalizeCorrectAnswer(question.correctAnswer, {
            optionA: question.optionA,
            optionB: question.optionB,
            optionC: question.optionC,
            optionD: question.optionD,
        });

        if (!normalizedAnswer) {
            // Cannot determine the answer, default to 'A'
            updates.correctAnswer = 'A';
            needsUpdate = true;
            console.warn(`[DB] ⚠️ Could not determine correct answer for "${question.questionText.substring(0, 30)}...". Defaulting to 'A'.`);
        } else if (question.correctAnswer !== normalizedAnswer) {
             // Answer was valid but not in canonical form (e.g., lowercase 'a')
            updates.correctAnswer = normalizedAnswer;
            needsUpdate = true;
            console.log(`[DB] ✅ Normalizing answer for question: "${question.questionText.substring(0, 30)}..."`);
        }

        if (needsUpdate) {
            batch.update(docSnap.ref, updates);
            fixedCount++;
        }
    }

    if (fixedCount > 0) {
        await batch.commit();
        console.log(`[DB] ✅ Batch commit successful. Fixed ${fixedCount} questions.`);
    } else {
        console.log(`[DB] ✅ All ${questionsSnap.size} questions are already valid.`);
    }
    
    return { total: questionsSnap.size, fixed: fixedCount };
};


// --- Result Management ---

export const getResultsForExam = async (examId: string): Promise<StudentResult[]> => {
    console.log(`[DB] 🚀 Fetching results for exam ${examId}...`);
    const resultsCol = collection(db, 'exams', examId, 'results');
    const q = query(resultsCol, orderBy('submittedAt', 'desc'));
    const resultsSnapshot = await getDocs(q);
    const results = resultsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StudentResult));
    console.log(`[DB] ✅ Fetched ${results.length} results for exam ${examId}.`);
    return results;
};

// --- Student Exam Taking ---
export const getExamById = async (examId: string): Promise<any | null> => {
    console.log(`[DB] 🚀 Fetching exam by ID: ${examId}...`);
    const examDocRef = doc(db, "exams", examId);
    const docSnap = await getDoc(examDocRef);

    if (docSnap.exists()) {
        console.log(`[DB] ✅ Found exam: ${docSnap.data().examTitle}`);
        return { id: docSnap.id, ...docSnap.data() };
    } else {
        console.warn(`[DB] ⚠️ Exam with ID ${examId} not found.`);
        return null;
    }
};

export const getExamByCode = async (examCode: string): Promise<any | null> => {
    console.log(`[DB] 🚀 Fetching exam by code: ${examCode}...`);
    const examsRef = collection(db, "exams");
    const q = query(examsRef, where("examCode", "==", examCode.toUpperCase()));
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
        console.warn(`[DB] ⚠️ Exam with code ${examCode} not found.`);
        return null;
    }
    const doc = querySnapshot.docs[0];
    console.log(`[DB] ✅ Found exam: ${doc.data().examTitle}`);
    return { id: doc.id, ...doc.data() };
};

export const submitResult = async (examId: string, resultData: Omit<StudentResult, 'id' | 'submittedAt'>): Promise<string> => {
    console.log(`[DB] 💾 Submitting result for exam ${examId}...`, resultData);
    const resultsCol = collection(db, 'exams', examId, 'results');
    const docRef = await addDoc(resultsCol, {
        ...resultData,
        submittedAt: Timestamp.now()
    });
    console.log(`[DB] ✅ Result submitted successfully with ID: ${docRef.id}`);
    return docRef.id;
};