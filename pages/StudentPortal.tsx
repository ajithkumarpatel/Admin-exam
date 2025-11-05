import React, { useState } from 'react';
import { getExamByCode } from '../services/firebase';
import type { Exam } from '../types';
import Spinner from '../components/Spinner';
import Modal from '../components/Modal';

const StudentPortal: React.FC = () => {
  const [examCode, setExamCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [foundExam, setFoundExam] = useState<Exam | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  
  const [studentDetails, setStudentDetails] = useState({
      name: '',
      email: '',
      seatNumber: ''
  });

  const handleFindExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examCode) {
        setError('Please enter an exam code.');
        return;
    }
    setLoading(true);
    setError('');
    console.log(`[UI] 🚀 Student attempting to find exam with code: ${examCode}`);
    try {
      const exam = await getExamByCode(examCode);
      if (exam) {
        console.log(`[UI] ✅ Exam found: ${exam.examTitle}`);
        setFoundExam(exam);
        setIsDetailsModalOpen(true);
      } else {
        console.warn(`[UI] ⚠️ Exam code not found: ${examCode}`);
        setError('Exam code not found. Please check the code and try again.');
      }
    } catch (err) {
      console.error(`[UI] ❌ Error finding exam with code ${examCode}:`, err);
      setError('An error occurred. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleDetailsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const { name, value } = e.target;
      setStudentDetails(prev => ({ ...prev, [name]: value }));
  };

  const handleStartExam = (e: React.FormEvent) => {
      e.preventDefault();
      if (!studentDetails.name || !studentDetails.email || !studentDetails.seatNumber) {
          alert("Please fill in all your details.");
          return;
      }
      console.log(`[UI] 🚀 Storing student details and starting exam ${foundExam?.id}...`, studentDetails);
      sessionStorage.setItem('studentDetails', JSON.stringify(studentDetails));
      window.location.hash = `#/take-exam/${foundExam?.id}`;
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full text-center">
        <h1 className="text-4xl font-bold text-primary mb-2">Online Exam Portal</h1>
        <p className="text-gray-600 mb-8">Enter your exam code to begin.</p>
        <div className="bg-white rounded-lg shadow-lg p-8">
          <form onSubmit={handleFindExam}>
            <div className="mb-4">
              <label className="sr-only" htmlFor="examCode">
                Exam Code
              </label>
              <input
                id="examCode"
                type="text"
                placeholder="e.g., EXAM001"
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                className="shadow appearance-none border rounded w-full py-3 px-4 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:ring-2 focus:ring-primary text-center uppercase"
              />
            </div>
            {error && <p className="text-red-500 text-xs italic mb-4">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary hover:bg-primary-hover text-white font-bold py-3 px-4 rounded focus:outline-none focus:shadow-outline disabled:bg-gray-400 flex items-center justify-center"
            >
              {loading ? <Spinner /> : 'Find Exam'}
            </button>
          </form>
        </div>
      </div>
      <Modal isOpen={isDetailsModalOpen} onClose={() => setIsDetailsModalOpen(false)} title="Confirm Your Details">
        <div className="text-center mb-4">
            <h3 className="text-lg font-semibold">{foundExam?.examTitle}</h3>
            <p className="text-sm text-gray-500">{foundExam?.description}</p>
        </div>
        <form onSubmit={handleStartExam} className="space-y-4">
            <div>
                <label className="block text-sm font-medium text-gray-700">Full Name</label>
                <input type="text" name="name" value={studentDetails.name} onChange={handleDetailsChange} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700">Email</label>
                <input type="email" name="email" value={studentDetails.email} onChange={handleDetailsChange} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700">Seat Number</label>
                <input type="text" name="seatNumber" value={studentDetails.seatNumber} onChange={handleDetailsChange} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
            </div>
            <div className="flex justify-end pt-4">
                <button type="submit" className="bg-primary text-white px-6 py-2 rounded-md hover:bg-primary-hover">Start Exam</button>
            </div>
        </form>
      </Modal>
    </div>
  );
};

export default StudentPortal;