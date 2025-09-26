import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import moduleService from '../services/moduleService';
import LoadingSpinner from '../components/common/LoadingSpinner';

const AdminCourseContentEditor = () => {
  const { courseId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [course, setCourse] = useState(null);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModuleForm, setShowModuleForm] = useState(false);
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [editingLesson, setEditingLesson] = useState(null);
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  // Drag & Drop state (must be declared before any conditional returns)
  const [dragInfo, setDragInfo] = useState(null); // { type: 'module'|'lesson', fromIndex, moduleId }
  const [dragOverModuleIdx, setDragOverModuleIdx] = useState(null);
  const [dragOverLessonKey, setDragOverLessonKey] = useState(null); // `${moduleId}:${lessonIndex}`
  
  const [moduleForm, setModuleForm] = useState({
    title: '',
    description: ''
  });
  
  const [lessonForm, setLessonForm] = useState({
    title: '',
    description: '',
    type: 'video',
    content: '',
    duration: '',
    questions: [] // For quiz and assessment types
  });

  useEffect(() => {
    if (user?.role !== 'course_admin' && user?.role !== 'website_admin') {
      navigate('/admin');
      return;
    }
    fetchCourseData();
  }, [courseId, user, navigate]);

  const fetchCourseData = async () => {
    try {
      setLoading(true);
      const [courseRes, modulesRes] = await Promise.all([
        api.get(`/courses/${courseId}`),
        moduleService.getModules(courseId)
      ]);
      
      setCourse(courseRes.data?.data || courseRes.data);
      if (modulesRes.success) {
        setModules(modulesRes.data);
      }
    } catch (error) {
      console.error('Error fetching course data:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetForms = () => {
    setModuleForm({ title: '', description: '' });
    setLessonForm({ title: '', description: '', type: 'video', content: '', duration: '', questions: [] });
    setShowModuleForm(false);
    setShowLessonForm(false);
    setEditingModule(null);
    setEditingLesson(null);
    setSelectedModuleId(null);
  };

  const handleCreateModule = async (e) => {
    e.preventDefault();
    if (!moduleForm.title) return;
    
    try {
      const res = await moduleService.createModule(courseId, moduleForm);
      if (res.success) {
        fetchCourseData();
        resetForms();
      }
    } catch (error) {
      console.error('Create module failed', error);
    }
  };

  const handleUpdateModule = async (e) => {
    e.preventDefault();
    if (!moduleForm.title || !editingModule) return;
    
    try {
      const res = await moduleService.updateModule(editingModule._id, moduleForm);
      if (res.success) {
        fetchCourseData();
        resetForms();
      }
    } catch (error) {
      console.error('Update module failed', error);
    }
  };

  const handleCreateLesson = async (e) => {
    e.preventDefault();
    if (!lessonForm.title || !selectedModuleId) return;
    
    try {
      // Map to backend contract
      const body = {
        title: lessonForm.title,
        description: lessonForm.description || '',
        duration: lessonForm.duration || 15,
        moduleId: selectedModuleId,
        type: lessonForm.type
      };
      if (lessonForm.type === 'video') body.videoUrl = lessonForm.content;
      else if (lessonForm.type === 'youtube') body.youtubeUrl = lessonForm.content;
      else if (lessonForm.type === 'quiz' || lessonForm.type === 'assessment') body.questions = lessonForm.questions;
      else body.htmlContent = lessonForm.content || '';

      const res = await api.post(`/courses/${courseId}/lessons`, body);
      if (res.data.success) {
        fetchCourseData();
        resetForms();
      }
    } catch (error) {
      console.error('Create lesson failed', error);
    }
  };

  const handleUpdateLesson = async (e) => {
    e.preventDefault();
    if (!lessonForm.title || !editingLesson) return;
    
    try {
      const payload = {
        title: lessonForm.title,
        type: lessonForm.type,
        content: lessonForm.content,
        duration: lessonForm.duration
      };
      
      if (lessonForm.type === 'quiz' || lessonForm.type === 'assessment') {
        payload.questions = lessonForm.questions;
      }
      
      await api.put(`/lessons/${editingLesson._id}`, payload);
      fetchCourseData();
      resetForms();
    } catch (error) {
      console.error('Update lesson failed', error);
    }
  };

  const handleDeleteModule = async (moduleId) => {
    if (!window.confirm('Delete this module and all its lessons?')) return;
    
    try {
      const res = await moduleService.deleteModule(moduleId);
      if (res.success) {
        fetchCourseData();
      }
    } catch (error) {
      console.error('Delete module failed', error);
    }
  };

  const handleDeleteLesson = async (lessonId) => {
    if (!window.confirm('Delete this lesson?')) return;
    
    try {
      await api.delete(`/lessons/${lessonId}`);
      fetchCourseData();
    } catch (error) {
      console.error('Delete lesson failed', error);
    }
  };

  const startEditModule = (module) => {
    setEditingModule(module);
    setModuleForm({
      title: module.title,
      description: module.description || ''
    });
    setShowModuleForm(true);
  };

  const startEditLesson = async (lesson) => {
    try {
      const res = await api.get(`/courses/${courseId}/lessons/${lesson._id}`);
      const data = res.data?.data || res.data;
      setEditingLesson({ _id: data._id });
      const lType = data.content?.type || 'text';
      const contentVal = lType === 'video' ? (data.content?.data?.videoUrl || '')
        : lType === 'youtube' ? (data.content?.data?.youtubeUrl || '')
        : lType === 'quiz' || lType === 'assessment' ? ''
        : (data.content?.data?.htmlContent || '');
      setLessonForm({
        title: data.title || '',
        description: data.description || '',
        type: lType,
        content: contentVal,
        duration: data.duration || '',
        questions: (lType === 'quiz' || lType === 'assessment') ? (data.content?.data?.questions || []) : []
      });
      setShowLessonForm(true);
    } catch (e) {
      console.error('Failed to load lesson', e);
    }
  };

  const getContentTypeIcon = (type) => {
    switch (type) {
      case 'video': return '🎥';
      case 'text': return '📄';
      case 'youtube': return '▶️';
      case 'quiz': return '❓';
      case 'assessment': return '📋';
      default: return '📝';
    }
  };

  const getContentTypeColor = (type) => {
    switch (type) {
      case 'video': return 'bg-blue-100 text-blue-600';
      case 'text': return 'bg-green-100 text-green-600';
      case 'youtube': return 'bg-red-100 text-red-600';
      case 'quiz': return 'bg-yellow-100 text-yellow-600';
      case 'assessment': return 'bg-purple-100 text-purple-600';
      default: return 'bg-gray-100 text-gray-600';
    }
  };

  if (loading) {
    return <LoadingSpinner size="lg" text="Loading course content..." />;
  }

  if (!course) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Course Not Found</h2>
          <button
            onClick={() => navigate('/admin')}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            Back to Admin
          </button>
        </div>
      </div>
    );
  }

  const totalLessons = modules.reduce((total, mod) => total + (mod.lessons?.length || 0), 0);
  const totalDuration = modules.reduce((total, mod) => 
    total + (mod.lessons?.reduce((lessonTotal, lesson) => lessonTotal + (lesson.duration || 0), 0) || 0), 0
  );

  const reorderArray = (arr, from, to) => {
    const copy = [...arr];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    return copy;
  };

  // Module DnD
  const onModuleDragStart = (index) => {
    setDragInfo({ type: 'module', fromIndex: index });
  };
  const onModuleDragOver = (e, targetIndex) => {
    if (dragInfo?.type !== 'module') return;
    e.preventDefault();
    setDragOverModuleIdx(targetIndex);
  };
  const onModuleDrop = async (e, targetIndex) => {
    e.preventDefault();
    if (!dragInfo || dragInfo.type !== 'module') return;
    const fromIndex = dragInfo.fromIndex;
    setDragOverModuleIdx(null);
    setDragInfo(null);
    if (fromIndex === targetIndex) return;
    const ordered = reorderArray([...modules].sort((a,b)=>a.order-b.order), fromIndex, targetIndex)
      .map((m, i) => ({ ...m, order: i + 1 }));
    setModules(ordered);
    try {
      await moduleService.reorderModules(courseId, ordered.map(m => m._id));
    } catch (ePersist) {
      console.error('Persist module order failed', ePersist);
      // Optional: refetch
      fetchCourseData();
    }
  };
  const onModuleDragEnd = () => {
    setDragOverModuleIdx(null);
    setDragInfo(null);
  };

  // Lesson DnD (within same module)
  const onLessonDragStart = (moduleId, index) => {
    setDragInfo({ type: 'lesson', moduleId, fromIndex: index });
  };
  const onLessonDragOver = (e, moduleId, targetIndex) => {
    if (dragInfo?.type !== 'lesson' || dragInfo.moduleId !== moduleId) return;
    e.preventDefault();
    setDragOverLessonKey(`${moduleId}:${targetIndex}`);
  };
  const onLessonDrop = async (e, moduleId, targetIndex) => {
    e.preventDefault();
    if (!dragInfo || dragInfo.type !== 'lesson' || dragInfo.moduleId !== moduleId) return;
    const fromIndex = dragInfo.fromIndex;
    setDragOverLessonKey(null);
    setDragInfo(null);
    if (fromIndex === targetIndex) return;
    const moduleIdx = modules.findIndex(m => m._id === moduleId);
    if (moduleIdx < 0) return;
    const mod = modules[moduleIdx];
    const lessonsOrdered = reorderArray([...(mod.lessons||[])].sort((a,b)=>a.order-b.order), fromIndex, targetIndex)
      .map((l, i) => ({ ...l, order: i + 1 }));
    const newModules = modules.map((m, i) => i === moduleIdx ? { ...m, lessons: lessonsOrdered } : m);
    setModules(newModules);
    try {
      await moduleService.reorderModuleLessons(moduleId, lessonsOrdered.map(l => l._id));
    } catch (ePersist) {
      console.error('Persist lesson order failed', ePersist);
      fetchCourseData();
    }
  };
  const onLessonDragEnd = () => {
    setDragOverLessonKey(null);
    setDragInfo(null);
  };

  // Question management for quiz/assessment
  const addQuestion = () => {
    setLessonForm({
      ...lessonForm,
      questions: [
        ...lessonForm.questions,
        {
          id: Date.now(),
          question: '',
          options: ['', '', '', ''],
          correctAnswer: 0,
          marks: 1
        }
      ]
    });
  };

  const updateQuestion = (questionIndex, field, value) => {
    const updatedQuestions = [...lessonForm.questions];
    updatedQuestions[questionIndex] = {
      ...updatedQuestions[questionIndex],
      [field]: value
    };
    setLessonForm({ ...lessonForm, questions: updatedQuestions });
  };

  const updateQuestionOption = (questionIndex, optionIndex, value) => {
    const updatedQuestions = [...lessonForm.questions];
    updatedQuestions[questionIndex].options[optionIndex] = value;
    setLessonForm({ ...lessonForm, questions: updatedQuestions });
  };

  const removeQuestion = (questionIndex) => {
    const updatedQuestions = lessonForm.questions.filter((_, index) => index !== questionIndex);
    setLessonForm({ ...lessonForm, questions: updatedQuestions });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center space-x-2 text-sm text-gray-500 mb-2">
                <span>My Courses</span>
                <span>/</span>
                <span>{course.title}</span>
              </div>
              <h1 className="text-3xl font-bold text-gray-900">Course Content Manager</h1>
              <p className="text-gray-600 mt-1">Organize your course into modules and lessons</p>
            </div>
            <button
              onClick={() => setShowModuleForm(true)}
              className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 flex items-center space-x-2"
            >
              <span>+</span>
              <span>Add Module</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="bg-white rounded-lg border p-8 mb-8">
          <div className="grid grid-cols-3 gap-8 text-center">
            <div>
              <div className="text-4xl font-bold text-blue-600">{modules.length}</div>
              <div className="text-gray-600 mt-1">Modules</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-blue-600">{totalLessons}</div>
              <div className="text-gray-600 mt-1">Lessons</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-blue-600">{totalDuration} min</div>
              <div className="text-gray-600 mt-1">Total Duration</div>
            </div>
          </div>
        </div>

        {/* Modules List */}
        <div className="space-y-6">
          {[...modules].sort((a, b) => a.order - b.order).map((module, moduleIndex) => (
            <div
              key={module._id}
              className={`bg-white rounded-lg border ${dragOverModuleIdx===moduleIndex ? 'ring-2 ring-blue-300' : ''}`}
              draggable
              onDragStart={() => onModuleDragStart(moduleIndex)}
              onDragOver={(e) => onModuleDragOver(e, moduleIndex)}
              onDrop={(e) => onModuleDrop(e, moduleIndex)}
              onDragEnd={onModuleDragEnd}
            >
              {/* Module Header */}
              <div className="p-6 border-b border-gray-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <div className="w-8 h-8 bg-gray-100 rounded flex items-center justify-center text-sm font-medium cursor-move" title="Drag to reorder">
                      ☰
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold text-gray-900">{module.title}</h3>
                      <p className="text-gray-600 mt-1">{module.description}</p>
                      <div className="flex items-center space-x-4 text-sm text-gray-500 mt-2">
                        <span>{module.lessons?.length || 0} lessons</span>
                        <span>•</span>
                        <span>{module.lessons?.reduce((total, lesson) => total + (lesson.duration || 0), 0)} minutes</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        setSelectedModuleId(module._id);
                        setShowLessonForm(true);
                      }}
                      className="bg-green-100 text-green-600 p-2 rounded hover:bg-green-200"
                    >
                      +
                    </button>
                    <button
                      onClick={() => startEditModule(module)}
                      className="bg-blue-100 text-blue-600 p-2 rounded hover:bg-blue-200"
                    >
                      ✏️
                    </button>
                    <button
                      onClick={() => handleDeleteModule(module._id)}
                      className="bg-red-100 text-red-600 p-2 rounded hover:bg-red-200"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>

              {/* Lessons */}
              {module.lessons && module.lessons.length > 0 && (
                <div className="p-6">
                  <div className="space-y-4">
                    {[...(module.lessons || [])].sort((a, b) => a.order - b.order).map((lesson, lessonIndex) => (
                      <div
                        key={lesson._id}
                        className={`border border-gray-200 rounded-lg p-4 ${dragOverLessonKey===`${module._id}:${lessonIndex}` ? 'ring-2 ring-blue-300' : ''}`}
                        draggable
                        onDragStart={() => onLessonDragStart(module._id, lessonIndex)}
                        onDragOver={(e) => onLessonDragOver(e, module._id, lessonIndex)}
                        onDrop={(e) => onLessonDrop(e, module._id, lessonIndex)}
                        onDragEnd={onLessonDragEnd}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-4">
                            <div className="w-8 h-8 bg-gray-100 rounded flex items-center justify-center text-sm cursor-move" title="Drag to reorder">☰</div>
                            <div className={`p-2 rounded ${getContentTypeColor(lesson.content?.type || lesson.type)}`}>
                              {getContentTypeIcon(lesson.content?.type || lesson.type)}
                            </div>
                            <div>
                              <h4 className="font-medium text-gray-900">{lesson.title}</h4>
                              <p className="text-gray-600 text-sm">{lesson.description}</p>
                              <div className="flex items-center space-x-4 text-xs text-gray-500 mt-1">
                                <span>⏱️ {lesson.duration || 15} minutes</span>
                                {lesson.isPreview && (
                                  <>
                                    <span>•</span>
                                    <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded">👁️ Preview</span>
                                  </>
                                )}
                                <span className={`px-2 py-0.5 rounded text-xs ${getContentTypeColor(lesson.content?.type || lesson.type)}`}>
                                  {lesson.content?.type || lesson.type}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => startEditLesson(lesson)}
                              className="bg-blue-100 text-blue-600 p-2 rounded hover:bg-blue-200"
                            >
                              ✏️
                            </button>
                            <button
                              onClick={() => handleDeleteLesson(lesson._id)}
                              className="bg-red-100 text-red-600 p-2 rounded hover:bg-red-200"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}

          {modules.length === 0 && (
            <div className="bg-white rounded-lg border p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
                <span className="text-2xl">📚</span>
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">No modules yet</h3>
              <p className="text-gray-600 mb-6">Start building your course by adding your first module</p>
              <button
                onClick={() => setShowModuleForm(true)}
                className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
              >
                Add Your First Module
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Module Form Modal */}
      {showModuleForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-md mx-4">
            <div className="p-6 border-b">
              <h2 className="text-xl font-semibold">
                {editingModule ? 'Edit Module' : 'Add New Module'}
              </h2>
            </div>
            <form onSubmit={editingModule ? handleUpdateModule : handleCreateModule} className="p-6">
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Module Title *
                </label>
                <input
                  type="text"
                  value={moduleForm.title}
                  onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g. Introduction to React"
                  required
                />
              </div>
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  value={moduleForm.description}
                  onChange={(e) => setModuleForm({ ...moduleForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows="3"
                  placeholder="Brief description of what this module covers"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={resetForms}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  {editingModule ? 'Update Module' : 'Add Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lesson Form Modal */}
      {showLessonForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-lg mx-4 max-h-[90vh] flex flex-col">
            <div className="p-6 border-b flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                {editingLesson ? 'Edit Lesson' : 'Add New Lesson'}
              </h2>
              <button
                onClick={resetForms}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <form onSubmit={editingLesson ? handleUpdateLesson : handleCreateLesson} className="p-6 overflow-y-auto">
              {/* Basic Information */}
              <div className="mb-6">
                <h3 className="font-medium text-gray-900 mb-4 pb-2 border-b">Basic Information</h3>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Lesson Title *
                    </label>
                    <input
                      type="text"
                      value={lessonForm.title}
                      onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="What is React?"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Lesson Type *
                    </label>
                    <select
                      value={lessonForm.type}
                      onChange={(e) => setLessonForm({ ...lessonForm, type: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="video">Video - Lecture recordings, tutorials</option>
                      <option value="text">Article - Text-based content</option>
                      <option value="youtube">YouTube - External videos</option>
                      <option value="quiz">Quiz - Interactive questions</option>
                      <option value="assessment">Assessment - Certification exam</option>
                    </select>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={lessonForm.description}
                    onChange={(e) => setLessonForm({ ...lessonForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    rows="3"
                    placeholder="Understanding React and its core concepts"
                  />
                </div>
              </div>

              {/* Content Details */}
              <div className="mb-6">
                <h3 className="font-medium text-gray-900 mb-4 pb-2 border-b">Content Details</h3>
                
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {lessonForm.type === 'video' ? 'Video Content URL' :
                     lessonForm.type === 'youtube' ? 'YouTube URL' :
                     lessonForm.type === 'quiz' ? 'Quiz Questions' :
                     lessonForm.type === 'assessment' ? 'Assessment Questions' : 'Article Content'}
                  </label>
                  {lessonForm.type === 'text' ? (
                    <textarea
                      value={lessonForm.content}
                      onChange={(e) => setLessonForm({ ...lessonForm, content: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      rows="6"
                      placeholder="Write your article content here..."
                    />
                  ) : lessonForm.type === 'quiz' || lessonForm.type === 'assessment' ? (
                    <div className="space-y-4">
                      {lessonForm.questions.map((question, questionIndex) => (
                        <div key={question.id} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex justify-between items-start mb-3">
                            <h4 className="font-medium text-gray-900">Question {questionIndex + 1}</h4>
                            <button
                              type="button"
                              onClick={() => removeQuestion(questionIndex)}
                              className="text-red-500 hover:text-red-700"
                            >
                              ✕
                            </button>
                          </div>
                          
                          <div className="mb-3">
                            <input
                              type="text"
                              value={question.question}
                              onChange={(e) => updateQuestion(questionIndex, 'question', e.target.value)}
                              placeholder="Enter your question here..."
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2 mb-3">
                            {question.options.map((option, optionIndex) => (
                              <div key={optionIndex} className="flex items-center space-x-2">
                                <input
                                  type="radio"
                                  name={`question-${questionIndex}`}
                                  checked={question.correctAnswer === optionIndex}
                                  onChange={() => updateQuestion(questionIndex, 'correctAnswer', optionIndex)}
                                  className="text-blue-600"
                                />
                                <input
                                  type="text"
                                  value={option}
                                  onChange={(e) => updateQuestionOption(questionIndex, optionIndex, e.target.value)}
                                  placeholder={`Option ${optionIndex + 1}`}
                                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center space-x-4">
                            <label className="text-sm font-medium text-gray-700">Marks:</label>
                            <input
                              type="number"
                              value={question.marks}
                              onChange={(e) => updateQuestion(questionIndex, 'marks', parseInt(e.target.value) || 1)}
                              min="1"
                              className="w-20 px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                          </div>
                        </div>
                      ))}
                      
                      <button
                        type="button"
                        onClick={addQuestion}
                        className="w-full border-2 border-dashed border-gray-300 rounded-lg py-3 text-gray-500 hover:border-blue-400 hover:text-blue-500 transition-colors"
                      >
                        + Add Question
                      </button>
                    </div>
                  ) : (
                    <input
                      type="url"
                      value={lessonForm.content}
                      onChange={(e) => setLessonForm({ ...lessonForm, content: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder={
                        lessonForm.type === 'video' ? 'https://example.com/video1.mp4' :
                        lessonForm.type === 'youtube' ? 'https://www.youtube.com/watch?v=...' : 'Content URL'
                      }
                    />
                  )}
                  {lessonForm.type === 'video' && (
                    <p className="text-xs text-gray-500 mt-1">
                      Upload or link to video content like lectures, demonstrations, or tutorials
                    </p>
                  )}
                  {(lessonForm.type === 'quiz' || lessonForm.type === 'assessment') && lessonForm.questions.length === 0 && (
                    <p className="text-xs text-gray-500 mt-1">
                      Add questions with multiple choice options. Select the correct answer for each question.
                    </p>
                  )}
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    value={lessonForm.duration}
                    onChange={(e) => setLessonForm({ ...lessonForm, duration: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="15"
                    min="1"
                  />
                </div>
              </div>

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={resetForms}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  {editingLesson ? 'Update Lesson' : 'Add Lesson'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminCourseContentEditor;