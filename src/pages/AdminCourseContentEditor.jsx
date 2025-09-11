import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/common/LoadingSpinner';
import api from '../services/api';
import moduleService from '../services/moduleService';

const AdminCourseContentEditor = () => {
  const { courseId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [course, setCourse] = useState(null);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('edit'); // 'edit' or 'preview'
  const [selectedModule, setSelectedModule] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState(null);
  
  // Module form state
  const [showAddModule, setShowAddModule] = useState(false);
  const [moduleForm, setModuleForm] = useState({ title: '', description: '', order: '' });
  const [creatingModule, setCreatingModule] = useState(false);
  
  // Lesson form state
  const [showAddLesson, setShowAddLesson] = useState(false);
  const [lessonForm, setLessonForm] = useState({
    title: '',
    type: 'text',
    content: '',
    videoUrl: '',
    order: '',
    duration: '',
    isPreview: false
  });
  const [creatingLesson, setCreatingLesson] = useState(false);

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

  const handleCreateModule = async (e) => {
    e.preventDefault();
    if (!moduleForm.title) return;
    
    try {
      setCreatingModule(true);
      const payload = { 
        title: moduleForm.title, 
        description: moduleForm.description 
      };
      if (moduleForm.order) payload.order = Number(moduleForm.order);
      
      const res = await moduleService.createModule(courseId, payload);
      if (res.success) {
        setModuleForm({ title: '', description: '', order: '' });
        setShowAddModule(false);
        fetchCourseData();
      }
    } catch (error) {
      console.error('Create module failed', error);
    } finally {
      setCreatingModule(false);
    }
  };

  const handleCreateLesson = async (e) => {
    e.preventDefault();
    if (!lessonForm.title || !selectedModule) return;
    
    try {
      setCreatingLesson(true);
      const payload = {
        title: lessonForm.title,
        type: lessonForm.type,
        content: lessonForm.type === 'text' ? lessonForm.content : lessonForm.videoUrl
      };
      if (lessonForm.order) payload.order = Number(lessonForm.order);
      
      const res = await api.post(`/modules/${selectedModule._id}/lessons`, payload);
      if (res.data.success) {
        setLessonForm({ title: '', type: 'text', content: '', videoUrl: '', order: '', duration: '', isPreview: false });
        setShowAddLesson(false);
        fetchCourseData();
      }
    } catch (error) {
      console.error('Create lesson failed', error);
    } finally {
      setCreatingLesson(false);
    }
  };

  const deleteModule = async (moduleId) => {
    if (!window.confirm('Delete this module and all its lessons?')) return;
    
    try {
      const res = await moduleService.deleteModule(moduleId);
      if (res.success) {
        fetchCourseData();
        if (selectedModule?._id === moduleId) {
          setSelectedModule(null);
          setSelectedLesson(null);
        }
      }
    } catch (error) {
      console.error('Delete module failed', error);
    }
  };

  const deleteLesson = async (lessonId) => {
    if (!window.confirm('Delete this lesson?')) return;
    
    try {
      await api.delete(`/lessons/${lessonId}`);
      fetchCourseData();
      if (selectedLesson?._id === lessonId) {
        setSelectedLesson(null);
      }
    } catch (error) {
      console.error('Delete lesson failed', error);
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

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/admin')}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Back to Admin
              </button>
              <h1 className="text-xl font-semibold text-gray-900">Edit: {course.title}</h1>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setActiveView('edit')}
                className={`px-3 py-1 rounded text-sm ${
                  activeView === 'edit' 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                Edit
              </button>
              <button
                onClick={() => setActiveView('preview')}
                className={`px-3 py-1 rounded text-sm ${
                  activeView === 'preview' 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                Preview
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Left Sidebar - Exactly like student view */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm border sticky top-8">
              {/* Course Info - Matching student layout */}
              <div className="p-6 border-b">
                <img
                  src={course.thumbnail || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500'}
                  alt={course.title}
                  className="w-full h-32 object-cover rounded-lg mb-4"
                />
                <h1 className="text-xl font-bold text-gray-900 mb-2">{course.title}</h1>
                <p className="text-sm text-gray-600 mb-4">{course.shortDescription}</p>
                
                {/* Course Stats */}
                <div className="space-y-2 text-sm text-gray-600 mb-4">
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>20h 0m</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                    <span>{modules.reduce((total, mod) => total + (mod.lessons?.length || 0), 0)} lessons</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    <span>2 students</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 text-yellow-400 fill-current" viewBox="0 0 20 20">
                      <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z"/>
                    </svg>
                    <span>4.8</span>
                  </div>
                </div>

                {/* Progress Bar (showing sample student progress) */}
                <div className="mb-4">
                  <div className="flex justify-between text-sm text-gray-600 mb-1">
                    <span>Progress</span>
                    <span>40%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: '40%' }}
                    ></div>
                  </div>
                </div>

                {/* Mark Complete Button (like student view) */}
                <button className="w-full bg-green-600 text-white py-3 px-4 rounded-lg hover:bg-green-700 font-semibold flex items-center justify-center space-x-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>Mark Complete</span>
                </button>
              </div>

              {/* Course Content Section */}
              <div className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold">Course Content</h3>
                  {activeView === 'edit' && (
                    <button
                      onClick={() => setShowAddModule(true)}
                      className="text-sm bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700"
                    >
                      Add Module
                    </button>
                  )}
                </div>

                {/* Add Module Form */}
                {showAddModule && activeView === 'edit' && (
                  <form onSubmit={handleCreateModule} className="mb-6 p-4 bg-gray-50 rounded">
                    <div className="space-y-3">
                      <input
                        name="title"
                        value={moduleForm.title}
                        onChange={(e) => setModuleForm(prev => ({ ...prev, title: e.target.value }))}
                        placeholder="Module title"
                        className="w-full border rounded px-3 py-2 text-sm"
                        required
                      />
                      <input
                        name="order"
                        type="number"
                        min="1"
                        value={moduleForm.order}
                        onChange={(e) => setModuleForm(prev => ({ ...prev, order: e.target.value }))}
                        placeholder="Order (optional)"
                        className="w-full border rounded px-3 py-2 text-sm"
                      />
                      <textarea
                        name="description"
                        value={moduleForm.description}
                        onChange={(e) => setModuleForm(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="Description (optional)"
                        rows="2"
                        className="w-full border rounded px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end space-x-2 mt-3">
                      <button
                        type="button"
                        onClick={() => setShowAddModule(false)}
                        className="px-3 py-1 text-sm border rounded hover:bg-gray-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingModule}
                        className="px-3 py-1 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                      >
                        {creatingModule ? 'Creating...' : 'Create'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Modules List - Exactly like student view */}
                <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                  {modules.length === 0 ? (
                    <p className="text-gray-500 text-sm">No modules yet. Add your first module!</p>
                  ) : (
                    modules.sort((a,b) => a.order - b.order).map((module) => (
                      <div key={module._id} className="border rounded-lg">
                        <div 
                          className={`px-3 py-2 bg-gray-100 border-b flex items-center justify-between cursor-pointer hover:bg-gray-50 ${
                            selectedModule?._id === module._id ? 'bg-blue-50 border-blue-200' : ''
                          }`}
                          onClick={() => setSelectedModule(module)}
                        >
                          <div className="flex items-center space-x-2">
                            <span className="text-xs text-gray-500">Module {module.order}</span>
                            <h4 className="text-sm font-semibold text-gray-800">{module.title}</h4>
                            <span className="text-xs text-gray-400">{module.lessons?.length || 0} lessons</span>
                          </div>
                          {activeView === 'edit' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteModule(module._id);
                              }}
                              className="text-red-600 hover:text-red-800 text-xs"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                        
                        {/* Lessons for this module */}
                        <div className="p-2 space-y-2">
                          {module.lessons && module.lessons.length > 0 ? module.lessons.map(lesson => (
                            <button
                              key={lesson._id}
                              onClick={() => setSelectedLesson(lesson)}
                              className={`w-full text-left p-3 rounded-lg border transition-colors ${
                                selectedLesson?._id === lesson._id ? 'bg-blue-50 border-blue-200' : 'hover:bg-gray-50 border-gray-200'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex-1">
                                  <div className="flex items-center space-x-2">
                                    <span className="text-sm text-gray-500">{lesson.order || 1}.</span>
                                    <span className="text-sm font-medium text-gray-900">{lesson.title}</span>
                                    {lesson.isPreview && (
                                      <span className="text-xs text-blue-600 font-medium">Free Preview</span>
                                    )}
                                  </div>
                                  <div className="flex items-center space-x-2 mt-1">
                                    <span className="text-xs text-gray-500">{lesson.duration || 15} min</span>
                                  </div>
                                </div>
                                {activeView === 'edit' && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteLesson(lesson._id);
                                    }}
                                    className="text-red-600 hover:text-red-800 text-xs ml-2"
                                  >
                                    Del
                                  </button>
                                )}
                              </div>
                            </button>
                          )) : (
                            <p className="text-xs text-gray-500 px-1 py-2">No lessons in this module yet.</p>
                          )}
                          
                          {/* Add Lesson Button */}
                          {activeView === 'edit' && selectedModule?._id === module._id && (
                            <div className="p-2 pl-6">
                              <button
                                onClick={() => setShowAddLesson(true)}
                                className="text-xs text-blue-600 hover:text-blue-800"
                              >
                                + Add Lesson
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Content Area - Matching student layout */}
          <div className="lg:col-span-3">
            {activeView === 'edit' ? (
              <div className="bg-white rounded-lg shadow-sm border p-6">
                {showAddLesson && selectedModule ? (
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold mb-4">Add Lesson to "{selectedModule.title}"</h3>
                    <form onSubmit={handleCreateLesson} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">Title</label>
                        <input
                          type="text"
                          value={lessonForm.title}
                          onChange={(e) => setLessonForm(prev => ({ ...prev, title: e.target.value }))}
                          className="w-full border rounded px-3 py-2"
                          required
                        />
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium mb-1">Type</label>
                        <select
                          value={lessonForm.type}
                          onChange={(e) => setLessonForm(prev => ({ ...prev, type: e.target.value }))}
                          className="w-full border rounded px-3 py-2"
                        >
                          <option value="text">Text</option>
                          <option value="youtube">YouTube Video</option>
                        </select>
                      </div>

                      {lessonForm.type === 'text' ? (
                        <div>
                          <label className="block text-sm font-medium mb-1">Content</label>
                          <textarea
                            value={lessonForm.content}
                            onChange={(e) => setLessonForm(prev => ({ ...prev, content: e.target.value }))}
                            rows="8"
                            className="w-full border rounded px-3 py-2"
                            placeholder="Enter your lesson content here..."
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-sm font-medium mb-1">YouTube URL</label>
                          <input
                            type="url"
                            value={lessonForm.videoUrl}
                            onChange={(e) => setLessonForm(prev => ({ ...prev, videoUrl: e.target.value }))}
                            className="w-full border rounded px-3 py-2"
                            placeholder="https://www.youtube.com/watch?v=..."
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium mb-1">Duration (minutes)</label>
                          <input
                            type="number"
                            min="1"
                            value={lessonForm.duration}
                            onChange={(e) => setLessonForm(prev => ({ ...prev, duration: e.target.value }))}
                            className="w-full border rounded px-3 py-2"
                            placeholder="15"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Order</label>
                          <input
                            type="number"
                            min="1"
                            value={lessonForm.order}
                            onChange={(e) => setLessonForm(prev => ({ ...prev, order: e.target.value }))}
                            className="w-full border rounded px-3 py-2"
                            placeholder="1"
                          />
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id="isPreview"
                          checked={lessonForm.isPreview || false}
                          onChange={(e) => setLessonForm(prev => ({ ...prev, isPreview: e.target.checked }))}
                        />
                        <label htmlFor="isPreview" className="text-sm">Make this a free preview lesson</label>
                      </div>

                      <div className="flex justify-end space-x-3">
                        <button
                          type="button"
                          onClick={() => setShowAddLesson(false)}
                          className="px-4 py-2 border rounded hover:bg-gray-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={creatingLesson}
                          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                        >
                          {creatingLesson ? 'Creating...' : 'Create Lesson'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : selectedLesson ? (
                  <div>
                    <div className="mb-6">
                      <div className="flex items-center space-x-2 text-sm text-gray-600 mb-2">
                        <span>Lesson {selectedLesson.order || 1}</span>
                        <span>•</span>
                        <span>{selectedLesson.isPreview ? 'Free Preview' : 'Premium Content'}</span>
                      </div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">{selectedLesson.title}</h2>
                    </div>
                    
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">Title</label>
                        <input
                          type="text"
                          defaultValue={selectedLesson.title}
                          className="w-full border rounded px-3 py-2"
                        />
                      </div>
                      
                      {selectedLesson.type === 'text' ? (
                        <div>
                          <label className="block text-sm font-medium mb-1">Content</label>
                          <textarea
                            defaultValue={selectedLesson.content}
                            rows="8"
                            className="w-full border rounded px-3 py-2"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-sm font-medium mb-1">YouTube URL</label>
                          <input
                            type="url"
                            defaultValue={selectedLesson.content}
                            className="w-full border rounded px-3 py-2"
                          />
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                          Save Changes
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <h2 className="text-2xl font-bold text-gray-900 mb-4">{course.title}</h2>
                    <p className="text-gray-600 mb-6">{course.description}</p>
                    <p className="text-gray-500">Select a module to add lessons, or select a lesson to edit it.</p>
                  </div>
                )}
              </div>
            ) : (
              // Preview Mode - Exactly like student view
              <div className="bg-white rounded-lg shadow-sm border">
                {selectedLesson ? (
                  <div className="p-6">
                    <div className="mb-6">
                      <div className="flex items-center space-x-2 text-sm text-gray-600 mb-2">
                        <span>Lesson {selectedLesson.order || 1}</span>
                        <span>•</span>
                        <span>{selectedLesson.isPreview ? 'Free Preview' : 'Premium Content'}</span>
                      </div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">{selectedLesson.title}</h2>
                    </div>
                    
                    {selectedLesson.type === 'youtube' && selectedLesson.content ? (
                      <div className="aspect-video mb-6">
                        <iframe
                          src={selectedLesson.content.replace('watch?v=', 'embed/')}
                          className="w-full h-full rounded"
                          allowFullScreen
                          title={selectedLesson.title}
                        />
                      </div>
                    ) : selectedLesson.type === 'text' ? (
                      <div className="prose max-w-none mb-6">
                        <p className="whitespace-pre-wrap text-gray-700 leading-relaxed">
                          {selectedLesson.content || 'No content available for this lesson.'}
                        </p>
                      </div>
                    ) : (
                      <div className="bg-gray-100 p-8 rounded-lg text-center mb-6">
                        <p className="text-gray-500">No content available for this lesson.</p>
                      </div>
                    )}

                    {/* Lesson Navigation */}
                    <div className="flex justify-between items-center pt-6 border-t">
                      <button className="flex items-center space-x-2 text-gray-600 hover:text-gray-900">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                        <span>Previous Lesson</span>
                      </button>
                      
                      <button className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700">
                        Mark Complete
                      </button>
                      
                      <button className="flex items-center space-x-2 text-gray-600 hover:text-gray-900">
                        <span>Next Lesson</span>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center">
                    <h2 className="text-2xl font-bold text-gray-900 mb-4">{course.title}</h2>
                    <p className="text-gray-600 mb-6">{course.description}</p>
                    
                    {/* Instructor Info */}
                    <div className="flex items-center justify-center space-x-4 mb-6">
                      <img
                        src="https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100"
                        alt="Instructor"
                        className="w-12 h-12 rounded-full object-cover"
                      />
                      <div className="text-left">
                        <p className="font-semibold text-gray-900">Course Instructor</p>
                        <p className="text-sm text-gray-600">Expert in {course.category}</p>
                      </div>
                    </div>

                    <p className="text-gray-500">Select a lesson from the sidebar to start learning</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminCourseContentEditor;
