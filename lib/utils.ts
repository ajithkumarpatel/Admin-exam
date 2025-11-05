import { Timestamp } from 'firebase/firestore';
import type { Question } from '../types';

export const formatDate = (timestamp: Timestamp): string => {
  if (!timestamp || !timestamp.toDate) return 'Invalid Date';
  return timestamp.toDate().toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Intelligently normalizes a raw answer string into a canonical 'A', 'B', 'C', or 'D'.
 * It accepts the letter itself, an option reference (e.g., 'optionB'), or the literal option text.
 * @param rawAnswer The raw string for the correct answer.
 * @param options An object containing the text of all four options.
 * @returns The canonical answer ('A', 'B', 'C', 'D') or null if it cannot be determined.
 */
export const normalizeCorrectAnswer = (
    rawAnswer: string | undefined,
    options: { optionA: string; optionB: string; optionC: string; optionD: string }
): 'A' | 'B' | 'C' | 'D' | null => {
    if (!rawAnswer) return null;

    const answer = rawAnswer.trim();
    const upperAnswer = answer.toUpperCase();

    // 1. Check for canonical 'A', 'B', 'C', 'D'
    if (['A', 'B', 'C', 'D'].includes(upperAnswer)) {
        return upperAnswer as 'A' | 'B' | 'C' | 'D';
    }

    // 2. Check for 'optionA', 'optionB', etc.
    if (upperAnswer === 'OPTIONA') return 'A';
    if (upperAnswer === 'OPTIONB') return 'B';
    if (upperAnswer === 'OPTIONC') return 'C';
    if (upperAnswer === 'OPTIOND') return 'D';

    // 3. Check against literal option text (case-insensitive)
    if (options.optionA && answer.toLowerCase() === options.optionA.trim().toLowerCase()) return 'A';
    if (options.optionB && answer.toLowerCase() === options.optionB.trim().toLowerCase()) return 'B';
    if (options.optionC && answer.toLowerCase() === options.optionC.trim().toLowerCase()) return 'C';
    if (options.optionD && answer.toLowerCase() === options.optionD.trim().toLowerCase()) return 'D';
    
    return null; // Could not normalize
};


interface ParsedCsvResult {
  validQuestions: Omit<Question, 'id'>[];
  invalidRows: { rowNumber: number; data: string; reason: string }[];
}

export const parseCsv = (fileContent: string): ParsedCsvResult => {
  console.log("🚀 Starting CSV parsing and validation...");
  const lines = fileContent.trim().split('\n');
  if (lines.length < 2) {
    console.error("❌ CSV Error: File must have a header and at least one data row.");
    return { validQuestions: [], invalidRows: [] };
  }
  
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s+/g, ''));
  const requiredHeaders = ['questiontext', 'optiona', 'optionb', 'optionc', 'optiond', 'correctanswer'];
  
  const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
  if (missingHeaders.length > 0) {
    throw new Error(`CSV file is missing required headers: ${missingHeaders.join(', ')}`);
  }
  
  const validQuestions: Omit<Question, 'id'>[] = [];
  const invalidRows: { rowNumber: number; data: string; reason: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const line = lines[i];
    console.group(`🧩 Validating Row ${rowNumber}`);
    
    // This regex handles quoted fields properly.
    const values = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
    
    const rawData: any = {};
    headers.forEach((header, index) => {
      // Remove quotes from start and end if they exist
      const value = values[index]?.trim().replace(/^"|"$/g, '');
      rawData[header] = value;
    });

    // --- Validation and Normalization ---
    const questionText = rawData.questiontext?.trim();
    const optionA = rawData.optiona?.trim();
    const optionB = rawData.optionb?.trim();
    const optionC = rawData.optionc?.trim();
    const optionD = rawData.optiond?.trim();
    
    if (!questionText || !optionA || !optionB || !optionC || !optionD) {
      const reason = 'Missing one or more required text fields (QuestionText, Options A-D)';
      console.error(`❌ Skipped invalid row ${rowNumber}: ${reason}`);
      invalidRows.push({ rowNumber, data: line, reason });
      console.groupEnd();
      continue;
    }
    
    const correctAnswer = normalizeCorrectAnswer(rawData.correctanswer, { optionA, optionB, optionC, optionD });

    if (!correctAnswer) {
      const reason = `Invalid or unmatchable correctAnswer: "${rawData.correctanswer || ''}".`;
      console.error(`❌ Skipped invalid row ${rowNumber}: ${reason}`);
      invalidRows.push({ rowNumber, data: line, reason });
      console.groupEnd();
      continue;
    }

    let category = rawData.category?.trim();
    if (!category) {
        console.log('⚠️ Missing category — defaulting to "General".');
        category = "General";
    }
    
    const marksRaw = rawData.marks?.trim();
    let marks = marksRaw ? Number(marksRaw) : 1;
    if (isNaN(marks) || marks <= 0) {
        console.log(`⚠️ Invalid marks value ("${marksRaw}") — defaulting to 1.`);
        marks = 1;
    }

    validQuestions.push({
      questionText,
      optionA,
      optionB,
      optionC,
      optionD,
      correctAnswer,
      category,
      marks,
    });
    console.log(`✅ Row ${rowNumber} passed validation.`);
    console.groupEnd();
  }
  
  console.log(`✅ CSV Parsing Complete: Found ${validQuestions.length} valid questions and ${invalidRows.length} invalid rows.`);
  return { validQuestions, invalidRows };
};

// --- New Function for Questions Only Upload ---
type QuestionOnly = Omit<Question, 'id' | 'correctAnswer'>;
interface ParsedQuestionsOnlyResult {
  validQuestions: QuestionOnly[];
  invalidRows: { rowNumber: number; data: string; reason: string }[];
}

export const parseQuestionsOnlyCsv = (fileContent: string): ParsedQuestionsOnlyResult => {
  console.log("🚀 Starting Questions-Only CSV parsing...");
  const lines = fileContent.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s+/g, ''));
  const requiredHeaders = ['questiontext', 'optiona', 'optionb', 'optionc', 'optiond'];
  if (requiredHeaders.some(h => !headers.includes(h))) {
    throw new Error(`CSV must include headers: ${requiredHeaders.join(', ')}`);
  }

  const validQuestions: QuestionOnly[] = [];
  const invalidRows: { rowNumber: number; data: string; reason: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const values = lines[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
    const rawData: any = {};
    headers.forEach((h, idx) => { rawData[h] = values[idx]?.trim().replace(/^"|"$/g, ''); });

    const questionText = rawData.questiontext;
    const { optiona, optionb, optionc, optiond } = rawData;

    if (!questionText || !optiona || !optionb || !optionc || !optiond) {
      invalidRows.push({ rowNumber, data: lines[i], reason: 'Missing required field(s)' });
      console.warn(`⚠️ Row ${rowNumber} missing required fields — skipped`);
      continue;
    }

    const marks = Number(rawData.marks);
    
    validQuestions.push({
      questionText,
      optionA: optiona,
      optionB: optionb,
      optionC: optionc,
      optionD: optiond,
      marks: isNaN(marks) || marks <= 0 ? 1 : marks,
      category: rawData.category || 'General',
    });
    console.log(`✅ Added Question from Row ${rowNumber}: "${questionText.substring(0,30)}..."`);
  }
  return { validQuestions, invalidRows };
};

// --- New Function for Answers Only Upload ---
export interface ParsedAnswer { questionText: string; correctAnswer: 'A' | 'B' | 'C' | 'D' }
interface ParsedAnswersOnlyResult {
    validAnswers: ParsedAnswer[];
    invalidRows: { rowNumber: number; data: string; reason: string }[];
}

export const parseAnswersOnlyCsv = (fileContent: string): ParsedAnswersOnlyResult => {
    console.log("🚀 Starting Answers-Only CSV parsing...");
    const lines = fileContent.trim().split('\n');
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s+/g, ''));
    const requiredHeaders = ['questiontext', 'correctanswer'];
     if (requiredHeaders.some(h => !headers.includes(h))) {
        throw new Error(`CSV must include headers: ${requiredHeaders.join(', ')}`);
    }

    const validAnswers: ParsedAnswer[] = [];
    const invalidRows: { rowNumber: number; data: string; reason: string }[] = [];

    for (let i = 1; i < lines.length; i++) {
        const rowNumber = i + 1;
        const values = lines[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
        const rawData: any = {};
        headers.forEach((h, idx) => { rawData[h] = values[idx]?.trim().replace(/^"|"$/g, ''); });

        const questionText = rawData.questiontext;
        const correctAnswer = rawData.correctanswer?.toUpperCase();

        if (!questionText || !correctAnswer) {
            invalidRows.push({ rowNumber, data: lines[i], reason: 'Missing questionText or correctAnswer' });
            continue;
        }

        if (!['A', 'B', 'C', 'D'].includes(correctAnswer)) {
            invalidRows.push({ rowNumber, data: lines[i], reason: `Invalid correctAnswer value: ${correctAnswer}` });
            continue;
        }

        validAnswers.push({ questionText, correctAnswer });
    }
    return { validAnswers, invalidRows };
};


export const exportToCsv = (data: any[], filename: string) => {
    if (data.length === 0) return;
    
    const headers = Object.keys(data[0]);
    const csvContent = [
        headers.join(','),
        ...data.map(row => headers.map(header => {
            let cell = row[header];
            if (cell instanceof Timestamp) {
                cell = formatDate(cell);
            }
            const cellString = String(cell ?? '').replace(/"/g, '""'); // Handle null/undefined
            return `"${cellString}"`;
        }).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
};