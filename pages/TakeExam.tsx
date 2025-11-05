import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { getQuestionsForExam, submitResult, getExamById } from '../services/firebase';
import type { Question, Exam } from '../types';
import Spinner from '../components/Spinner';
import StudentHeader from '../components/StudentHeader';

type TakeExamProps = { examId: string };

const TakeExam: React.FC<TakeExamProps> = ({ examId }) => {
  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  const studentDetails = useMemo(() => {
    const storedDetails = sessionStorage.getItem('studentDetails');
    if (!storedDetails) {
        console.error("[EXAM] ❌ Student details not found in session storage.");
        setError("Student details not found. Please start the exam from the portal.");
        return null;
    }
    return JSON.parse(storedDetails);
  }, []);
  
  const handleSubmit = useCallback(async () => {
    if(isFinished) return;
    console.log('[SUBMIT] 🚀 Starting exam submission process...');

    let score = 0;
    const totalMarks = questions.length;
    console.log('[SUBMIT] 📝 Student Answers:', answers);
    console.log('[SUBMIT] 🧐 Comparing answers...');

    questions.forEach(q => {
        const studentAnswer = answers[q.id!] || 'Not Answered';
        const correctAnswer = q.correctAnswer;
        const isCorrect = studentAnswer === correctAnswer;
        if (isCorrect) {
            score += 1; // Each question is worth 1 mark
        }
        console.log(`[SUBMIT] Q: "${q.questionText.substring(0, 30)}..." | Student: ${studentAnswer} | Correct: ${correctAnswer} | Result: ${isCorrect ? '✅ Correct' : '❌ Incorrect'}`);
    });
    
    console.log(`[SUBMIT] 🧮 Final calculated score: ${score} / ${totalMarks}`);

    try {
        await submitResult(examId, {
            ...studentDetails,
            score: score,
            total: totalMarks,
        });
        setFinalScore(score);
        setIsFinished(true);
        console.log('[SUBMIT] ✅ Exam finished and results saved successfully.');
        sessionStorage.removeItem('studentDetails'); // Clean up
    } catch (err) {
        console.error("[SUBMIT] ❌ Failed to submit results to database", err);
        setError("Could not submit your results. Please contact an administrator.");
    }
  }, [isFinished, questions, answers, examId, studentDetails]);


  useEffect(() => {
    const fetchExamData = async () => {
      if (!studentDetails) return;
      console.log(`[EXAM] 🚀 Student loading exam screen for exam ID: ${examId}`);
      setLoading(true);
      setError('');
      try {
        const [fetchedExam, fetchedQuestions] = await Promise.all([
          getExamById(examId),
          getQuestionsForExam(examId)
        ]);

        if (!fetchedExam) {
          setError("Exam details could not be found.");
          setLoading(false);
          return;
        }

        if (fetchedQuestions.length === 0) {
            setError("No questions found for this exam.");
        } else {
             console.log(`[EXAM] ✅ Exam data loaded successfully: "${fetchedExam.examTitle}" with ${fetchedQuestions.length} questions.`);
             setExam(fetchedExam);
             setQuestions(fetchedQuestions);
             setTimeLeft(fetchedExam.duration * 60);
        }
      } catch (err) {
        console.error('[EXAM] ❌ Failed to load exam data:', err);
        setError('Failed to load exam data. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchExamData();
  }, [examId, studentDetails]);

  useEffect(() => {
    if (timeLeft > 0 && !isFinished) {
      const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
      return () => clearTimeout(timer);
    } else if (timeLeft === 0 && !isFinished && questions.length > 0) {
      console.log('[EXAM] ⏰ Time is up! Submitting exam automatically...');
      handleSubmit();
    }
  }, [timeLeft, isFinished, questions, handleSubmit]);
  
  const handleAnswerSelect = (questionId: string, answer: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };
  
  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (loading) {
    return <div className="flex items-center justify-center h-screen"><Spinner /></div>;
  }
  
  if (error) {
    return <div className="flex items-center justify-center h-screen text-red-500 p-4 text-center">{error}</div>;
  }
  
  if(isFinished) {
    return (
        <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4 text-center">
            <div className="bg-white p-10 rounded-xl shadow-lg">
                <h1 className="text-3xl font-bold text-primary mb-4">Exam Submitted!</h1>
                <p className="text-gray-700 mb-2">Thank you, <span className="font-semibold">{studentDetails.name}</span>.</p>
                <p className="text-xl text-gray-800">You scored:</p>
                <p className="text-5xl font-bold text-gray-900 my-4">{finalScore} / {questions.length}</p>
                <a href="#/student-portal" className="inline-block mt-4 bg-primary text-white px-6 py-2 rounded-md hover:bg-primary-hover">
                    Take Another Exam
                </a>
            </div>
        </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  
  return (
    <div className="min-h-screen bg-gray-100">
      <StudentHeader 
        examTitle={exam?.examTitle || "Online Exam"} 
        timeLeft={formatTime(timeLeft)} 
        progress={`Question ${currentQuestionIndex + 1} of ${questions.length}`}
      />
      <main className="max-w-3xl mx-auto p-4 sm:p-6 lg:p-8">
        {currentQuestion && (
            <div className="bg-white p-8 rounded-lg shadow-lg">
                <p className="text-sm text-gray-500 mb-2">Category: {currentQuestion.category}</p>
                <h2 className="text-2xl font-semibold text-gray-800 mb-6">{currentQuestionIndex + 1}. {currentQuestion.questionText}</h2>
                <div className="space-y-4">
                    {['A', 'B', 'C', 'D'].map(opt => (
                        <label key={opt} className="flex items-center p-4 border rounded-lg cursor-pointer hover:bg-blue-50 has-[:checked]:bg-blue-100 has-[:checked]:border-primary">
                             <input 
                                type="radio" 
                                name={currentQuestion.id} 
                                value={opt}
                                checked={answers[currentQuestion.id!] === opt}
                                onChange={() => handleAnswerSelect(currentQuestion.id!, opt)}
                                className="h-5 w-5 text-primary focus:ring-primary"
                             />
                             <span className="ml-4 text-gray-700">{currentQuestion[`option${opt as 'A' | 'B' | 'C' | 'D'}`]}</span>
                        </label>
                    ))}
                </div>

                <div className="mt-8 flex justify-between items-center">
                    <span className="text-sm text-gray-600">Question {currentQuestionIndex + 1} of {questions.length}</span>
                    {currentQuestionIndex < questions.length - 1 ? (
                        <button onClick={handleNext} className="bg-primary text-white px-8 py-2 rounded-md hover:bg-primary-hover">Next</button>
                    ) : (
                        <button onClick={handleSubmit} className="bg-accent text-white px-8 py-2 rounded-md hover:bg-emerald-600">Submit Exam</button>
                    )}
                </div>
            </div>
        )}
      </main>
    </div>
  );
};

export default TakeExam;