import React, { useState, useEffect, useMemo } from 'react';
import type { StudentResult, Question } from '../types';
import { getResultsForExam, getQuestionsForExam } from '../services/firebase';
import { formatDate, exportToCsv } from '../lib/utils';
import Spinner from '../components/Spinner';
import Modal from '../components/Modal';

type ViewResultsProps = { examId: string };

const ViewResults: React.FC<ViewResultsProps> = ({ examId }) => {
  const [results, setResults] = useState<StudentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<StudentResult | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  useEffect(() => {
    const fetchResults = async () => {
      console.log(`[UI] 🚀 Fetching results for exam ${examId}...`);
      setLoading(true);
      try {
        const resultsData = await getResultsForExam(examId);
        setResults(resultsData);
      } catch (error) {
        console.error("❌ Error fetching results:", error);
        alert("Could not fetch results. Please check the console for errors.");
      } finally {
        setLoading(false);
      }
    };
    fetchResults();
  }, [examId]);
  
  const handleViewDetails = async (result: StudentResult) => {
    console.log(`[UI] 🚀 Fetching questions to show details for result ${result.id}...`);
    setSelectedResult(result);
    setIsDetailsModalOpen(true);
    setLoadingQuestions(true);
    try {
        const questions = await getQuestionsForExam(examId);
        setExamQuestions(questions);
    } catch (error) {
        console.error("❌ Failed to fetch questions for details view:", error);
    } finally {
        setLoadingQuestions(false);
    }
  };

  const handleCloseDetailsModal = () => {
    setIsDetailsModalOpen(false);
    setSelectedResult(null);
    setExamQuestions([]);
  };

  const filteredResults = useMemo(() => {
    if (!searchTerm) return results;
    return results.filter(r => 
      r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.seatNumber.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [results, searchTerm]);

  const stats = useMemo(() => {
    const totalAttempts = results.length;
    if (totalAttempts === 0) return { totalAttempts: 0, avgScore: 0, highestScore: 0 };
    
    const totalScore = results.reduce((acc, r) => acc + r.score, 0);
    const avgScore = totalScore / totalAttempts;
    const highestScore = Math.max(...results.map(r => r.score));

    return {
      totalAttempts,
      avgScore: parseFloat(avgScore.toFixed(2)),
      highestScore,
    };
  }, [results]);
  
  const handleExport = () => {
      if (filteredResults.length === 0) {
          alert("No data to export.");
          return;
      }
      const dataToExport = filteredResults.map(r => ({
          name: r.name,
          email: r.email,
          seatNumber: r.seatNumber,
          score: r.score,
          total: r.total,
          submittedAt: formatDate(r.submittedAt),
      }));
      const filename = `results-exam-${examId}.csv`;
      console.log(`[UI] ℹ️ Exporting ${dataToExport.length} results to ${filename}...`);
      exportToCsv(dataToExport, filename);
  }

  if (loading) return <div className="flex justify-center mt-10"><Spinner /></div>;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-4">
         <h1 className="text-3xl font-bold text-gray-800">Exam Results</h1>
         <button onClick={() => window.location.hash = '#/dashboard'} className="text-primary hover:underline">&larr; Back to Dashboard</button>
      </div>
       <p className="text-gray-500 mb-6">Showing results for Exam ID: <span className="font-mono bg-gray-200 text-gray-800 px-2 py-1 rounded">{examId}</span></p>
      
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-white p-6 rounded-lg shadow-md"><h4 className="text-sm font-medium text-gray-500">Total Attempts</h4><p className="text-3xl font-bold text-gray-800">{stats.totalAttempts}</p></div>
        <div className="bg-white p-6 rounded-lg shadow-md"><h4 className="text-sm font-medium text-gray-500">Average Score</h4><p className="text-3xl font-bold text-gray-800">{stats.avgScore}</p></div>
        <div className="bg-white p-6 rounded-lg shadow-md"><h4 className="text-sm font-medium text-gray-500">Highest Score</h4><p className="text-3xl font-bold text-gray-800">{stats.highestScore}</p></div>
      </div>

      <div className="bg-white shadow-lg rounded-xl overflow-hidden">
        <div className="p-4 flex flex-col md:flex-row justify-between items-center space-y-2 md:space-y-0">
            <input 
                type="text" 
                placeholder="Search by name, email, or seat no..." 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full md:w-1/3 rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary"
            />
            <button onClick={handleExport} className="bg-accent text-white px-4 py-2 rounded-md hover:bg-emerald-600">Export to CSV</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-gray-600">
            <thead className="text-xs text-gray-700 uppercase bg-gray-100">
              <tr>
                <th scope="col" className="px-6 py-3">Student Name</th>
                <th scope="col" className="px-6 py-3">Email</th>
                <th scope="col" className="px-6 py-3">Seat No.</th>
                <th scope="col" className="px-6 py-3">Score</th>
                <th scope="col" className="px-6 py-3">Submitted At</th>
                <th scope="col" className="px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredResults.map(result => (
                <tr key={result.id} className="bg-white border-b hover:bg-gray-50">
                  <td className="px-6 py-4 font-medium text-gray-900">{result.name}</td>
                  <td className="px-6 py-4">{result.email}</td>
                  <td className="px-6 py-4">{result.seatNumber}</td>
                  <td className="px-6 py-4 font-semibold">{result.score} / {result.total}</td>
                  <td className="px-6 py-4">{formatDate(result.submittedAt)}</td>
                  <td className="px-6 py-4"><button className="text-primary hover:underline" onClick={() => handleViewDetails(result)}>View Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredResults.length === 0 && <p className="text-center text-gray-500 py-10">No results found for this exam.</p>}
        </div>
      </div>
      
      <Modal isOpen={isDetailsModalOpen} onClose={handleCloseDetailsModal} title={`Details for ${selectedResult?.name}`}>
        {loadingQuestions ? <Spinner/> : 
        <div>
            <div className="mb-4 p-4 bg-gray-100 rounded-lg">
                <h4 className="font-bold text-lg">{selectedResult?.name}</h4>
                <p className="text-sm text-gray-600">{selectedResult?.email} | Seat No: {selectedResult?.seatNumber}</p>
                <p className="font-semibold mt-2">Final Score: {selectedResult?.score} / {selectedResult?.total}</p>
            </div>
            <h5 className="font-bold mb-2">Exam Questions & Correct Answers</h5>
             <p className="text-xs text-gray-500 mb-4 italic">Note: Student's specific answers are not stored in the current version. This view shows all exam questions for reference.</p>
            <ul className="space-y-3 max-h-80 overflow-y-auto">
                {examQuestions.map((q, index) => (
                    <li key={q.id} className="p-3 bg-gray-50 rounded-md border">
                        <p className="font-semibold">{index + 1}. {q.questionText}</p>
                        <p className="text-sm text-green-600 mt-1">Correct Answer: {q.correctAnswer}</p>
                    </li>
                ))}
            </ul>
        </div>
        }
      </Modal>
    </div>
  );
};

export default ViewResults;