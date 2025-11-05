import React, { useState, useEffect, useCallback } from 'react';
import type { Question } from '../types';
import { addQuestionsInBatch, addSingleQuestion, getQuestionsForExam, addQuestionsOnlyBatch, updateAnswersBatch, verifyAndFixQuestions } from '../services/firebase';
import { parseCsv, parseQuestionsOnlyCsv, parseAnswersOnlyCsv, normalizeCorrectAnswer } from '../lib/utils';
import type { ParsedAnswer } from '../lib/utils';
import { AddIcon, UploadIcon, DeleteIcon } from '../components/Icons';
import Spinner from '../components/Spinner';

type ManageQuestionsProps = { examId: string };

const ManualQuestionForm: React.FC<{ examId: string, onQuestionAdded: () => void }> = ({ examId, onQuestionAdded }) => {
    const initialFormState = {
        questionText: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctAnswer: 'A' as any, // Allow flexible input
        category: '',
        marks: 1
    };
    const [formData, setFormData] = useState<Omit<Question, 'id'>>(initialFormState);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: name === 'marks' ? Number(value) : value
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setError('');
        console.group(`🧩 Validating Manual Question: "${formData.questionText.substring(0,30)}..."`);

        // --- Trim all string inputs ---
        const trimmedData = {
          ...formData,
          questionText: formData.questionText.trim(),
          optionA: formData.optionA.trim(),
          optionB: formData.optionB.trim(),
          optionC: formData.optionC.trim(),
          optionD: formData.optionD.trim(),
          category: formData.category.trim(),
        };

        if (!trimmedData.questionText || !trimmedData.optionA || !trimmedData.optionB || !trimmedData.optionC || !trimmedData.optionD) {
            const errorMsg = 'Question Text and all four options are required.';
            setError(errorMsg);
            console.error(`❌ Validation failed: ${errorMsg}`);
            setIsSaving(false);
            console.groupEnd();
            return;
        }

        // --- Normalize and Validate Correct Answer ---
        const normalizedAnswer = normalizeCorrectAnswer(trimmedData.correctAnswer, {
            optionA: trimmedData.optionA,
            optionB: trimmedData.optionB,
            optionC: trimmedData.optionC,
            optionD: trimmedData.optionD,
        });

        if (!normalizedAnswer) {
            const errorMsg = `Invalid Correct Answer. Please enter A, B, C, D, or the full text of the correct option.`;
            setError(errorMsg);
            console.error(`❌ Validation failed: ${errorMsg}`);
            setIsSaving(false);
            console.groupEnd();
            return;
        }
        
        // --- Prepare final data object ---
        const dataToSave: Omit<Question, 'id'> = {
            ...trimmedData,
            correctAnswer: normalizedAnswer,
            category: trimmedData.category || 'General',
            marks: typeof trimmedData.marks === 'number' && !isNaN(trimmedData.marks) ? trimmedData.marks : 1,
        };
        
        console.log('✅ Passed Validation. Ready to save:', dataToSave);
        console.groupEnd();

        try {
            await addSingleQuestion(examId, dataToSave);
            setFormData(initialFormState); // Reset form
            onQuestionAdded(); // Trigger refetch
        } catch (err) {
            console.error("❌ Error adding question:", err);
            setError('Failed to save question. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 border p-4 rounded-lg">
            <div>
                <label className="block text-sm font-medium text-gray-700">Question Text</label>
                <textarea name="questionText" value={formData.questionText} onChange={handleChange} required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary"></textarea>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {['A', 'B', 'C', 'D'].map(opt => (
                    <div key={opt}>
                        <label className="block text-sm font-medium text-gray-700">Option {opt}</label>
                        <input type="text" name={`option${opt}`} value={formData[`option${opt as 'A' | 'B' | 'C' | 'D'}`]} onChange={handleChange} required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" />
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-700">Correct Answer</label>
                    <input type="text" name="correctAnswer" value={formData.correctAnswer} onChange={handleChange} placeholder="A, B, C, D, or option text" required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">Category</label>
                    <input type="text" name="category" value={formData.category} onChange={handleChange} placeholder="e.g., General" className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" />
                </div>
            </div>
             {error && <p className="text-red-500 text-sm">{error}</p>}
            <div className="flex justify-end">
                <button type="submit" disabled={isSaving} className="flex items-center space-x-2 bg-primary text-white px-4 py-2 rounded-md shadow-sm hover:bg-primary-hover disabled:bg-gray-400">
                    {isSaving ? <Spinner /> : <AddIcon className="w-5 h-5" />}
                    <span>Save Question</span>
                </button>
            </div>
        </form>
    );
};


const ManageQuestions: React.FC<ManageQuestionsProps> = ({ examId }) => {
  const [activeTab, setActiveTab] = useState('manual');
  
  // State for existing questions list
  const [existingQuestions, setExistingQuestions] = useState<Question[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(true);
  
  // State for verification tool
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState('');

  // State for "Bulk Upload (All-in-one)"
  const [questions, setQuestions] = useState<Omit<Question, 'id'>[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [invalidCsvRows, setInvalidCsvRows] = useState<{ rowNumber: number; data: string; reason: string }[]>([]);

  // State for "Upload Questions Only"
  const [questionsOnly, setQuestionsOnly] = useState<Omit<Question, 'id'|'correctAnswer'>[]>([]);
  const [invalidRowsQuestions, setInvalidRowsQuestions] = useState<{ rowNumber: number; data: string; reason: string }[]>([]);
  const [loadingQuestionsUpload, setLoadingQuestionsUpload] = useState(false);
  const [questionsUploadMessage, setQuestionsUploadMessage] = useState('');

  // State for "Upload Answers Only"
  const [answersOnly, setAnswersOnly] = useState<ParsedAnswer[]>([]);
  const [invalidRowsAnswers, setInvalidRowsAnswers] = useState<{ rowNumber: number; data: string; reason: string }[]>([]);
  const [loadingAnswersUpload, setLoadingAnswersUpload] = useState(false);
  const [answersUploadMessage, setAnswersUploadMessage] = useState('');


  const fetchExistingQuestions = useCallback(async () => {
    setLoadingExisting(true);
    try {
        const data = await getQuestionsForExam(examId);
        setExistingQuestions(data);
    } catch(err) {
        console.error("Failed to fetch existing questions", err);
    } finally {
        setLoadingExisting(false);
    }
  }, [examId]);

  useEffect(() => {
    fetchExistingQuestions();
  }, [fetchExistingQuestions]);

  const handleAllInOneFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    setInvalidCsvRows([]);
    setQuestions([]);
    try {
      const text = await file.text();
      const result = parseCsv(text);
      setQuestions(result.validQuestions);
      setInvalidCsvRows(result.invalidRows);

      if (result.invalidRows.length > 0) {
        setErrorMessage(`Found ${result.invalidRows.length} invalid rows. They are listed below and will not be uploaded.`);
      }
      if(result.validQuestions.length > 0) {
        setSuccessMessage(`Found ${result.validQuestions.length} valid questions ready for upload.`);
      }

    } catch (error: any) {
      setErrorMessage(error.message || 'Failed to parse CSV file.');
      setQuestions([]);
    } finally {
      setLoading(false);
    }
    event.target.value = '';
  };

  const handleAllInOneUpload = async () => {
    if (questions.length === 0) {
      setErrorMessage("No valid questions to upload.");
      return;
    }
    setLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    console.log(`🚀 Uploading ${questions.length} verified questions...`);
    try {
      await addQuestionsInBatch(examId, questions);
      setSuccessMessage(`✅ ${questions.length} questions uploaded successfully!`);
      setQuestions([]);
      setInvalidCsvRows([]);
      fetchExistingQuestions();
    } catch (error) {
      setErrorMessage("Failed to upload questions. Please check the console for details.");
      console.error("❌ Error during batch upload:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleQuestionsOnlyFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLoadingQuestionsUpload(true);
    setQuestionsUploadMessage('');
    try {
      const text = await file.text();
      const { validQuestions, invalidRows } = parseQuestionsOnlyCsv(text);
      setQuestionsOnly(validQuestions);
      setInvalidRowsQuestions(invalidRows);
      setQuestionsUploadMessage(`Previewing ${validQuestions.length} valid questions. ${invalidRows.length} rows were skipped.`);
    } catch (e: any) {
      setQuestionsUploadMessage(`Error: ${e.message}`);
    } finally {
      setLoadingQuestionsUpload(false);
      event.target.value = '';
    }
  };

  const handleQuestionsOnlyUpload = async () => {
    if (questionsOnly.length === 0) return;
    setLoadingQuestionsUpload(true);
    try {
      await addQuestionsOnlyBatch(examId, questionsOnly);
      setQuestionsUploadMessage(`✅ ${questionsOnly.length} questions uploaded successfully!`);
      setQuestionsOnly([]);
      setInvalidRowsQuestions([]);
      fetchExistingQuestions();
    } catch (e) {
      setQuestionsUploadMessage(`Error uploading questions. See console.`);
      console.error(e);
    } finally {
      setLoadingQuestionsUpload(false);
    }
  };
  
  const handleAnswersOnlyFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLoadingAnswersUpload(true);
    setAnswersUploadMessage('');
    try {
      const text = await file.text();
      const { validAnswers, invalidRows } = parseAnswersOnlyCsv(text);
      setAnswersOnly(validAnswers);
      setInvalidRowsAnswers(invalidRows);
      setAnswersUploadMessage(`Found ${validAnswers.length} valid answers to upload. ${invalidRows.length} rows were skipped.`);
    } catch (e: any) {
      setAnswersUploadMessage(`Error: ${e.message}`);
    } finally {
      setLoadingAnswersUpload(false);
      event.target.value = '';
    }
  };

  const handleAnswersOnlyUpload = async () => {
    if (answersOnly.length === 0) return;
    setLoadingAnswersUpload(true);
    try {
      const { successCount, notFound } = await updateAnswersBatch(examId, answersOnly);
      let message = `✅ ${successCount} of ${answersOnly.length} answers matched and updated successfully.`;
      if (notFound.length > 0) {
        message += `\n⚠️ ${notFound.length} questions from your file were not found in the database and were skipped.`;
      }
      setAnswersUploadMessage(message);
      setAnswersOnly([]);
      setInvalidRowsAnswers([]);
      fetchExistingQuestions();
    } catch (e) {
      setAnswersUploadMessage(`Error updating answers. See console.`);
      console.error(e);
    } finally {
      setLoadingAnswersUpload(false);
    }
  };

  const handleVerifyQuestions = async () => {
    setIsVerifying(true);
    setVerificationStatus('🔍 Verifying...');
    try {
        const result = await verifyAndFixQuestions(examId);
        const statusMessage = `✅ Verification complete. Scanned ${result.total} questions. Found and fixed ${result.fixed} issues.`;
        setVerificationStatus(statusMessage);
        alert(statusMessage);
        if (result.fixed > 0) {
            fetchExistingQuestions(); // Refresh list if changes were made
        }
    } catch (error) {
        console.error("❌ Verification failed:", error);
        const errorMsg = '❌ Verification failed. Check console for details.';
        setVerificationStatus(errorMsg);
        alert(errorMsg);
    } finally {
        setIsVerifying(false);
    }
  };


  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-4">
         <h1 className="text-3xl font-bold text-gray-800">Manage Questions</h1>
         <button onClick={() => window.location.hash = '#/dashboard'} className="text-primary hover:underline">&larr; Back to Dashboard</button>
      </div>
      <p className="text-gray-500 mb-6">For Exam ID: <span className="font-mono bg-gray-200 text-gray-800 px-2 py-1 rounded">{examId}</span></p>

      <div className="bg-white p-6 rounded-lg shadow-lg mb-8">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8" aria-label="Tabs">
            <button onClick={() => setActiveTab('manual')} className={`${activeTab === 'manual' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>Manual Entry</button>
            <button onClick={() => setActiveTab('upload')} className={`${activeTab === 'upload' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>Bulk Upload (All-in-one)</button>
            <button onClick={() => setActiveTab('uploadQuestions')} className={`${activeTab === 'uploadQuestions' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>Upload Questions Only</button>
            <button onClick={() => setActiveTab('uploadAnswers')} className={`${activeTab === 'uploadAnswers' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>Upload Answers Only</button>
          </nav>
        </div>

        {activeTab === 'manual' && (
          <div className="mt-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Add a Single Question</h3>
            <ManualQuestionForm examId={examId} onQuestionAdded={fetchExistingQuestions} />
          </div>
        )}

        {activeTab === 'upload' && (
          <div className="mt-6">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Upload Questions from CSV (All-in-one)</h3>
            <p className="text-sm text-gray-500 mb-4">Required columns: QuestionText, OptionA, OptionB, OptionC, OptionD, CorrectAnswer. Optional: Category, Marks.</p>
            <input type="file" accept=".csv" onChange={handleAllInOneFileChange} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-primary hover:file:bg-blue-100"/>
            {loading && <div className="flex justify-center mt-4"><Spinner /></div>}
            {invalidCsvRows.length > 0 && <div className="mt-4 p-2 bg-red-50 border-red-200 rounded"><h4 className="font-semibold text-red-700">Invalid Rows ({invalidCsvRows.length})</h4><p className="text-sm text-red-600">These rows will be skipped.</p></div>}
            {questions.length > 0 && <div className="mt-4 p-2 bg-green-50 border-green-200 rounded"><h4 className="font-semibold text-green-700">Previewing {questions.length} Valid Questions</h4><p className="text-sm text-green-600">Click upload to save these questions.</p></div>}
            {successMessage && !questions.length && <p className="text-green-500 mt-4">{successMessage}</p>}
            {questions.length > 0 && <div className="mt-4 flex justify-end"><button onClick={handleAllInOneUpload} disabled={loading} className="flex items-center space-x-2 bg-primary text-white px-4 py-2 rounded-md"><UploadIcon className="w-5 h-5"/><span>Confirm & Upload {questions.length} Questions</span></button></div>}
          </div>
        )}

        {activeTab === 'uploadQuestions' && (
            <div className="mt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-2">Step 1: Upload Questions File</h3>
                <p className="text-sm text-gray-500 mb-4">Required columns: QuestionText, OptionA, OptionB, OptionC, OptionD. Optional: Marks, Category.</p>
                <input type="file" accept=".csv" onChange={handleQuestionsOnlyFileChange} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-primary hover:file:bg-blue-100" />
                {loadingQuestionsUpload && <div className="flex justify-center mt-4"><Spinner/></div>}
                {questionsUploadMessage && <p className="mt-4 text-gray-600 whitespace-pre-wrap">{questionsUploadMessage}</p>}
                {questionsOnly.length > 0 && (
                  <div className="mt-4 flex justify-end">
                    <button onClick={handleQuestionsOnlyUpload} disabled={loadingQuestionsUpload} className="flex items-center space-x-2 bg-primary text-white px-4 py-2 rounded-md"><UploadIcon className="w-5 h-5"/><span>Upload {questionsOnly.length} Questions</span></button>
                  </div>
                )}
            </div>
        )}

        {activeTab === 'uploadAnswers' && (
             <div className="mt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-2">Step 2: Upload Answers File</h3>
                <p className="text-sm text-gray-500 mb-4">Required columns: QuestionText, CorrectAnswer. This will match questions by 'QuestionText' and update them.</p>
                <input type="file" accept=".csv" onChange={handleAnswersOnlyFileChange} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-primary hover:file:bg-blue-100" />
                {loadingAnswersUpload && <div className="flex justify-center mt-4"><Spinner/></div>}
                {answersUploadMessage && <p className="mt-4 text-gray-600 whitespace-pre-wrap">{answersUploadMessage}</p>}
                {answersOnly.length > 0 && (
                  <div className="mt-4 flex justify-end">
                    <button onClick={handleAnswersOnlyUpload} disabled={loadingAnswersUpload} className="flex items-center space-x-2 bg-primary text-white px-4 py-2 rounded-md"><UploadIcon className="w-5 h-5"/><span>Upload {answersOnly.length} Answers</span></button>
                  </div>
                )}
            </div>
        )}

      </div>

      <div className="bg-white p-6 rounded-lg shadow-lg">
         <div className="flex justify-between items-center mb-4">
             <h3 className="text-lg font-medium text-gray-900">Existing Questions ({existingQuestions.length})</h3>
             <button onClick={handleVerifyQuestions} disabled={isVerifying} className="px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-100 rounded-md hover:bg-indigo-200 disabled:bg-gray-200 disabled:text-gray-500">
                 {isVerifying ? 'Verifying...' : 'Verify & Fix Questions'}
             </button>
         </div>
         {verificationStatus && <p className="text-sm text-gray-600 mb-4 p-2 bg-gray-100 rounded">{verificationStatus}</p>}

          {loadingExisting ? <Spinner/> :
            <div className="overflow-x-auto max-h-96 border rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-gray-100 sticky top-0">
                  <tr>
                    <th className="p-2 text-left">#</th>
                    <th className="p-2 text-left">Question Text</th>
                    <th className="p-2 text-left">Marks</th>
                    <th className="p-2 text-left">Correct Answer</th>
                  </tr>
                </thead>
                <tbody>
                  {existingQuestions.map((q, i) => (
                    <tr key={q.id} className="border-t">
                      <td className="p-2">{i+1}</td>
                      <td className="p-2">{q.questionText}</td>
                      <td className="p-2">{q.marks}</td>
                      <td className="p-2 font-semibold">{q.correctAnswer ? q.correctAnswer : <span className="text-red-500 font-normal">Missing</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {existingQuestions.length === 0 && <p className="text-center p-4 text-gray-500">No questions have been added to this exam yet.</p>}
            </div>
          }
      </div>

    </div>
  );
};

export default ManageQuestions;