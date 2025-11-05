import React, { useState, useEffect, useCallback } from 'react';
import type { Exam } from '../types';
import { getExams, deleteExam, addExam, updateExam } from '../services/firebase';
import { formatDate } from '../lib/utils';
import { AddIcon, EditIcon, DeleteIcon, AddIcon as AddQuestionIcon, ViewIcon, ChartIcon, CopyIcon } from '../components/Icons';
import Spinner from '../components/Spinner';
import Modal from '../components/Modal';
import { Timestamp } from 'firebase/firestore';

const ExamForm: React.FC<{ exam: Partial<Exam> | null, onSave: (exam: any) => void, onCancel: () => void }> = ({ exam, onSave, onCancel }) => {
  const [formData, setFormData] = useState({
    examTitle: exam?.examTitle || '',
    description: exam?.description || '',
    duration: exam?.duration || 60,
    dateTime: exam?.dateTime ? exam.dateTime.toDate().toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16),
  });
  
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'number' ? Number(value) : value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dataToSave = {
        ...formData,
        dateTime: Timestamp.fromDate(new Date(formData.dateTime))
    };
    onSave(dataToSave);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
        <div>
            <label className="block text-sm font-medium text-gray-700">Title</label>
            <input type="text" name="examTitle" value={formData.examTitle} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
        </div>
        <div>
            <label className="block text-sm font-medium text-gray-700">Description</label>
            <textarea name="description" value={formData.description} onChange={handleChange} rows={3} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
        </div>
        <div>
            <label className="block text-sm font-medium text-gray-700">Duration (minutes)</label>
            <input type="number" name="duration" value={formData.duration} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
        </div>
         <div>
            <label className="block text-sm font-medium text-gray-700">Date & Time</label>
            <input type="datetime-local" name="dateTime" value={formData.dateTime} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary" required/>
        </div>
        <div className="flex justify-end space-x-3 pt-4">
            <button type="button" onClick={onCancel} className="bg-gray-200 text-gray-700 px-4 py-2 rounded-md hover:bg-gray-300">Cancel</button>
            <button type="submit" className="bg-primary text-white px-4 py-2 rounded-md hover:bg-primary-hover">Save Exam</button>
        </div>
    </form>
  )
};

const Dashboard: React.FC = () => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentExam, setCurrentExam] = useState<Exam | null>(null);

  const fetchExams = useCallback(async () => {
    console.log('[UI] 🚀 Dashboard fetching exams...');
    setLoading(true);
    try {
      const examsData = await getExams();
      setExams(examsData);
    } catch (error) {
      console.error("❌ Error fetching exams:", error);
      alert("Could not fetch exams. Please check the console for errors.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchExams();
  }, [fetchExams]);

  const handleOpenModal = (exam: Exam | null = null) => {
    setCurrentExam(exam);
    setIsModalOpen(true);
  };
  
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentExam(null);
  }

  const handleSaveExam = async (examData: any) => {
      try {
        if(currentExam) {
            console.log(`[UI] 💾 Updating exam ${currentExam.id}...`);
            await updateExam(currentExam.id, examData);
        } else {
            console.log('[UI] 💾 Creating new exam...');
            await addExam(examData);
        }
        fetchExams();
        handleCloseModal();
      } catch (error) {
        console.error("❌ Error saving exam:", error);
        alert("Failed to save exam. Please try again.");
      }
  };

  const handleDelete = async (examId: string) => {
    const confirmationText = "Are you sure you want to delete this exam?\nThis will permanently remove the exam, its questions, and all student results.";
    if(window.confirm(confirmationText)){
        console.log(`[UI] 🗑️ Attempting to delete exam ${examId}...`);
        try {
            await deleteExam(examId);
            setExams(prevExams => prevExams.filter(exam => exam.id !== examId));
            alert("✅ Exam deleted successfully!");
        } catch (error) {
            console.error("❌ Error deleting exam:", error);
            alert("❌ Failed to delete exam. Check console for details.");
        }
    }
  };
  
  const handleCopyCode = (code: string) => {
      navigator.clipboard.writeText(code).then(() => {
          console.log(`[UI] ℹ️ Copied exam code to clipboard: ${code}`);
          alert(`Copied exam code: ${code}`);
      });
  };
  
  const handleNavigate = (path: string) => {
    window.location.hash = path;
  };

  if (loading) return <div className="flex justify-center mt-10"><Spinner /></div>;

  return (
    <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-gray-800">Exam Dashboard</h1>
            <button onClick={() => handleOpenModal()} className="flex items-center space-x-2 bg-primary text-white px-4 py-2 rounded-md shadow-sm hover:bg-primary-hover">
                <AddIcon className="w-5 h-5"/>
                <span>Create New Exam</span>
            </button>
        </div>

        <div className="bg-white shadow-lg rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-gray-600">
                    <thead className="text-xs text-gray-700 uppercase bg-gray-100">
                        <tr>
                            <th scope="col" className="px-6 py-3">Title</th>
                            <th scope="col" className="px-6 py-3">Duration</th>
                            <th scope="col" className="px-6 py-3">Date & Time</th>
                            <th scope="col" className="px-6 py-3">Questions</th>
                            <th scope="col" className="px-6 py-3">Exam Code</th>
                            <th scope="col" className="px-6 py-3 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {exams.map(exam => (
                            <tr key={exam.id} className="bg-white border-b hover:bg-gray-50">
                                <td className="px-6 py-4 font-medium text-gray-900">{exam.examTitle}</td>
                                <td className="px-6 py-4">{exam.duration} mins</td>
                                <td className="px-6 py-4">{formatDate(exam.dateTime)}</td>
                                <td className="px-6 py-4">{exam.totalQuestions}</td>
                                <td className="px-6 py-4">
                                    <span className="font-mono bg-gray-200 text-gray-800 px-2 py-1 rounded">{exam.examCode}</span>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center justify-center space-x-2">
                                        <button onClick={() => handleOpenModal(exam)} className="text-blue-500 hover:text-blue-700" title="Edit Exam"><EditIcon className="w-5 h-5"/></button>
                                        <button onClick={() => handleDelete(exam.id)} className="text-red-500 hover:text-red-700" title="Delete Exam"><DeleteIcon className="w-5 h-5"/></button>
                                        <button onClick={() => handleNavigate(`#/manage-questions/${exam.id}`)} className="text-green-500 hover:text-green-700" title="Add/View Questions"><AddQuestionIcon className="w-5 h-5"/></button>
                                        <button onClick={() => handleNavigate(`#/view-results/${exam.id}`)} className="text-purple-500 hover:text-purple-700" title="View Results"><ChartIcon className="w-5 h-5"/></button>
                                        <button onClick={() => handleCopyCode(exam.examCode)} className="text-gray-500 hover:text-gray-700" title="Copy Code"><CopyIcon className="w-5 h-5"/></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                 {exams.length === 0 && <p className="text-center text-gray-500 py-10">No exams found. Create one to get started!</p>}
            </div>
        </div>
        <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={currentExam ? 'Edit Exam' : 'Create New Exam'}>
            <ExamForm exam={currentExam} onSave={handleSaveExam} onCancel={handleCloseModal} />
        </Modal>
    </div>
  );
};

export default Dashboard;