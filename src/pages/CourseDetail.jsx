import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useCourse } from '../context/CourseContext';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/common/LoadingSpinner';
import LessonPlayer from '../components/course/LessonPlayer';
import userService from '../services/userService';

const CourseDetail = () => {
  const { id } = useParams();
  const { 
    currentCourse, 
    currentEnrollment, 
    loading, 
    error, 
    fetchCourse, 
    fetchEnrollmentDetails, 
    enrollInCourse,
    updateCurrentLesson,
    getLesson,
    createLesson,
    modules
  } = useCourse();
  const { user, isAuthenticated } = useAuth();
  
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [creatingLesson, setCreatingLesson] = useState(false);
  const [lessonForm, setLessonForm] = useState({
    title: '',
    description: '',
    duration: '',
    order: '',
    isPreview: false,
    video: null,
  youtubeUrl: '',
  moduleId: ''
  });
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
    if (id) {
      fetchCourse(id);
      if (isAuthenticated) {
        fetchEnrollmentDetails(id).then(() => {
          setIsEnrolled(true);
        }).catch(() => {
          setIsEnrolled(false);
        });
      }
    }
  }, [id, isAuthenticated]);

  useEffect(() => {
    const init = async () => {
      if (currentCourse && currentCourse.lessons && currentCourse.lessons.length > 0) {
        const defaultLesson = currentEnrollment?.progress?.currentLesson 
          ? currentCourse.lessons.find(l => l._id === currentEnrollment.progress.currentLesson._id)
          : currentCourse.lessons[0];
        if (defaultLesson) {
          // Fetch full content (videoUrl etc.)
            try {
              setLoadingLesson(true);
              const full = await getLesson(currentCourse._id, defaultLesson._id);
              if (full.success) {
                setSelectedLesson(full.data);
              } else {
                setSelectedLesson(defaultLesson); // fallback
              }
            } finally {
              setLoadingLesson(false);
            }
        }
      }
    };
    init();
  }, [currentCourse, currentEnrollment]);

  const handleEnroll = async () => {
    if (!isAuthenticated) {
      alert('Please log in to enroll in courses');
      return;
    }

    setEnrolling(true);
    const result = await enrollInCourse(id);
    
    if (result.success) {
      setIsEnrolled(true);
      await fetchEnrollmentDetails(id);
      alert('Successfully enrolled in course!');
    } else {
      alert(result.error || 'Failed to enroll in course');
    }
    setEnrolling(false);
  };

  const handleLessonSelect = async (lesson) => {
    setLoadingLesson(true);
    try {
      // Always fetch full content to include videoUrl/data
      const full = await getLesson(currentCourse._id, lesson._id);
      if (full.success) {
        setSelectedLesson(full.data);
      } else {
        setSelectedLesson(lesson);
      }
      if (isEnrolled && currentEnrollment) {
        await updateCurrentLesson(currentEnrollment.course._id, lesson._id);
      }
    } finally {
      setLoadingLesson(false);
    }
  };

  const handleLessonComplete = (lessonId) => {
    // Optionally auto-advance to next lesson
    if (currentCourse && currentCourse.lessons) {
      const currentIndex = currentCourse.lessons.findIndex(l => l._id === lessonId);
      if (currentIndex >= 0 && currentIndex < currentCourse.lessons.length - 1) {
        const nextLesson = currentCourse.lessons[currentIndex + 1];
        setSelectedLesson(nextLesson);
      }
    }
  };

  const handleBookmark = async (lessonId, isBookmarking) => {
    try {
      if (isBookmarking) {
        await userService.addBookmark(lessonId);
      } else {
        await userService.removeBookmark(lessonId);
      }
      return true;
    } catch (error) {
      console.error('Bookmark error:', error);
      return false;
    }
  };

  const formatDuration = (minutes) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  const getProgressPercentage = () => {
    if (!currentEnrollment?.progress) return 0;
    return currentEnrollment.progress.progressPercentage || 0;
  };

  const isLessonCompleted = (lessonId) => {
    return currentEnrollment?.progress?.completedLessons?.some(cl => cl.lesson === lessonId) || false;
  };

  const handleLessonFormChange = (e) => {
    const { name, value, type, checked, files } = e.target;
    if (type === 'checkbox') {
      setLessonForm(prev => ({ ...prev, [name]: checked }));
    } else if (type === 'file') {
      setLessonForm(prev => ({ ...prev, video: files[0] }));
    } else {
      setLessonForm(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleCreateLesson = async (e) => {
    e.preventDefault();
    if (!lessonForm.title || !lessonForm.description) return;
    const formData = new FormData();
    formData.append('title', lessonForm.title);
    formData.append('description', lessonForm.description);
    if (lessonForm.duration) formData.append('duration', lessonForm.duration);
    if (lessonForm.order) formData.append('order', lessonForm.order);
    formData.append('isPreview', lessonForm.isPreview);
    if (lessonForm.video) formData.append('video', lessonForm.video);
    if (lessonForm.youtubeUrl) formData.append('youtubeUrl', lessonForm.youtubeUrl);
    setCreatingLesson(true);
    const result = await createLesson(currentCourse._id, formData);
    setCreatingLesson(false);
    if (result.success) {
      // reset form
  setLessonForm({ title: '', description: '', duration: '', order: '', isPreview: false, video: null, youtubeUrl: '', moduleId: '' });
      setShowLessonForm(false);
    } else {
      alert('Failed to create lesson');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <LoadingSpinner size="lg" text="Loading course..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Error Loading Course</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <a
            href="/courses"
            className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
          >
            Back to Courses
          </a>
        </div>
      </div>
    );
  }

  if (!currentCourse) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Course Not Found</h2>
          <a
            href="/courses"
            className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
          >
            Back to Courses
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Course Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm border sticky top-8">
              {/* Course Info */}
              <div className="p-6 border-b">
                <img
                  src={currentCourse.thumbnail || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500'}
                  alt={currentCourse.title}
                  className="w-full h-32 object-cover rounded-lg mb-4"
                />
                <h1 className="text-xl font-bold text-gray-900 mb-2">{currentCourse.title}</h1>
                <p className="text-sm text-gray-600 mb-4">{currentCourse.shortDescription}</p>
                
                {/* Course Stats */}
                <div className="space-y-2 text-sm text-gray-600 mb-4">
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{formatDuration(currentCourse.duration)}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                    <span>{currentCourse.totalLessons} lessons</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    <span>{currentCourse.totalEnrollments} students</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 text-yellow-400 fill-current" viewBox="0 0 20 20">
                      <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z"/>
                    </svg>
                    <span>{currentCourse.rating ? currentCourse.rating.toFixed(1) : 'New'}</span>
                  </div>
                </div>

                {/* Progress Bar (if enrolled) */}
                {isEnrolled && (
                  <div className="mb-4">
                    <div className="flex justify-between text-sm text-gray-600 mb-1">
                      <span>Progress</span>
                      <span>{getProgressPercentage()}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${getProgressPercentage()}%` }}
                      ></div>
                    </div>
                  </div>
                )}

                {/* Enroll Button */}
                {!isEnrolled && (
                  <button
                    onClick={handleEnroll}
                    disabled={enrolling}
                    className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg hover:bg-blue-700 disabled:opacity-50 font-semibold"
                  >
                    {enrolling ? 'Enrolling...' : `Enroll Now - ${currentCourse.price === 0 ? 'Free' : `$${currentCourse.price}`}`}
                  </button>
                )}
              </div>

                {/* Modules & Lessons List */}
              <div className="p-6">
                <h3 className="text-lg font-semibold mb-4">Course Content</h3>
                {user && ['course_admin','website_admin'].includes(user.role) && (
                  <div className="mb-4">
                    <button
                      onClick={() => setShowLessonForm(s => !s)}
                      className="w-full mb-2 flex items-center justify-center space-x-2 text-sm px-3 py-2 border rounded-lg hover:bg-gray-50"
                    >
                      <span>{showLessonForm ? 'Hide Lesson Form' : 'Add New Lesson'}</span>
                    </button>
                    {showLessonForm && (
                      <form onSubmit={handleCreateLesson} className="space-y-3 border p-3 rounded-lg text-sm">
                        <input
                          type="text"
                          name="title"
                          placeholder="Title"
                          value={lessonForm.title}
                          onChange={handleLessonFormChange}
                          className="w-full border rounded px-2 py-1"
                          required
                        />
                        <textarea
                          name="description"
                          placeholder="Description"
                          value={lessonForm.description}
                          onChange={handleLessonFormChange}
                          className="w-full border rounded px-2 py-1"
                          rows="2"
                          required
                        />
                        <div className="flex space-x-2">
                          <input
                            type="number"
                            name="duration"
                            placeholder="Duration (min)"
                            value={lessonForm.duration}
                            onChange={handleLessonFormChange}
                            className="w-1/2 border rounded px-2 py-1"
                            min="0"
                          />
                          <input
                            type="number"
                            name="order"
                            placeholder="Order"
                            value={lessonForm.order}
                            onChange={handleLessonFormChange}
                            className="w-1/2 border rounded px-2 py-1"
                            min="1"
                          />
                        </div>
                        {modules && modules.length > 0 && (
                          <select
                            name="moduleId"
                            value={lessonForm.moduleId}
                            onChange={handleLessonFormChange}
                            className="w-full border rounded px-2 py-1"
                          >
                            <option value="">-- No Module (course-level) --</option>
                            {modules.map(m => (
                              <option key={m._id} value={m._id}>{m.order}. {m.title}</option>
                            ))}
                          </select>
                        )}
                        <div className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            id="isPreview"
                            name="isPreview"
                            checked={lessonForm.isPreview}
                            onChange={handleLessonFormChange}
                          />
                          <label htmlFor="isPreview">Free Preview</label>
                        </div>
                        <input
                          type="file"
                          name="video"
                          accept="video/mp4,video/webm,video/ogg,video/quicktime"
                          onChange={handleLessonFormChange}
                          className="w-full text-xs"
                        />
                        <input
                          type="url"
                          name="youtubeUrl"
                          placeholder="YouTube URL (alternative to video file)"
                          value={lessonForm.youtubeUrl || ''}
                          onChange={handleLessonFormChange}
                          className="w-full border rounded px-2 py-1 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={creatingLesson}
                          className="w-full bg-green-600 text-white py-2 rounded hover:bg-green-700 disabled:opacity-50"
                        >
                          {creatingLesson ? 'Uploading...' : 'Create Lesson'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
                <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                  {/* Modules first */}
                  {modules && modules.length > 0 && modules.sort((a,b)=>a.order-b.order).map(mod => (
                    <div key={mod._id} className="border rounded-lg">
                      <div className="px-3 py-2 bg-gray-100 border-b flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs text-gray-500">Module {mod.order}</span>
                          <h4 className="text-sm font-semibold text-gray-800">{mod.title}</h4>
                          <span className="text-xs text-gray-400">{mod.totalLessons} lessons</span>
                        </div>
                      </div>
                      <div className="p-2 space-y-2">
                        {mod.lessons && mod.lessons.length > 0 ? mod.lessons.sort((a,b)=>a.order-b.order).map(lesson => (
                          <button
                            key={lesson._id}
                            onClick={() => handleLessonSelect(lesson)}
                            className={`w-full text-left p-3 rounded-lg border transition-colors ${selectedLesson?._id === lesson._id ? 'bg-blue-50 border-blue-200' : 'hover:bg-gray-50 border-gray-200'}`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex-1">
                                <div className="flex items-center space-x-2">
                                  <span className="text-sm text-gray-500">{lesson.order}.</span>
                                  <span className="text-sm font-medium text-gray-900">{lesson.title}</span>
                                  {isLessonCompleted(lesson._id) && (
                                    <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                    </svg>
                                  )}
                                </div>
                                <div className="flex items-center space-x-2 mt-1">
                                  <span className="text-xs text-gray-500">{lesson.duration || 0} min</span>
                                  {lesson.isPreview && (
                                    <span className="text-xs text-blue-600 font-medium">Free</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </button>
                        )) : (
                          <p className="text-xs text-gray-500 px-1 py-2">No lessons in this module yet.</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {/* Ungrouped lessons (those not in a module) */}
                  {currentCourse.lessons && currentCourse.lessons.filter(l => !modules || !modules.some(m => m.lessons?.some(ml => ml._id === l._id))).length > 0 && (
                    <div className="border rounded-lg">
                      <div className="px-3 py-2 bg-gray-100 border-b">
                        <h4 className="text-sm font-semibold text-gray-800">Ungrouped Lessons</h4>
                      </div>
                      <div className="p-2 space-y-2">
                        {currentCourse.lessons.filter(l => !modules || !modules.some(m => m.lessons?.some(ml => ml._id === l._id))).map(lesson => (
                          <button
                            key={lesson._id}
                            onClick={() => handleLessonSelect(lesson)}
                            className={`w-full text-left p-3 rounded-lg border transition-colors ${selectedLesson?._id === lesson._id ? 'bg-blue-50 border-blue-200' : 'hover:bg-gray-50 border-gray-200'}`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex-1">
                                <div className="flex items-center space-x-2">
                                  <span className="text-sm text-gray-500">{lesson.order}.</span>
                                  <span className="text-sm font-medium text-gray-900">{lesson.title}</span>
                                  {isLessonCompleted(lesson._id) && (
                                    <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                    </svg>
                                  )}
                                </div>
                                <div className="flex items-center space-x-2 mt-1">
                                  <span className="text-xs text-gray-500">{lesson.duration || 0} min</span>
                                  {lesson.isPreview && (
                                    <span className="text-xs text-blue-600 font-medium">Free</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3">
            {loadingLesson && (
              <div className="bg-white rounded-lg shadow-sm border p-8 text-center mb-4">
                <p className="text-gray-600">Loading lesson...</p>
              </div>
            )}
            {selectedLesson ? (
              <LessonPlayer
                lesson={selectedLesson}
                enrollment={currentEnrollment}
                onLessonComplete={handleLessonComplete}
                onBookmark={handleBookmark}
              />
            ) : (
              <div className="bg-white rounded-lg shadow-sm border p-8 text-center">
                <h2 className="text-2xl font-bold text-gray-900 mb-4">{currentCourse.title}</h2>
                <p className="text-gray-600 mb-6">{currentCourse.description}</p>
                
                {/* Instructor Info */}
                <div className="flex items-center justify-center space-x-4 mb-6">
                  <img
                    src={currentCourse.instructor?.avatar || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100'}
                    alt={currentCourse.instructor?.name}
                    className="w-12 h-12 rounded-full object-cover"
                  />
                  <div className="text-left">
                    <p className="font-semibold text-gray-900">{currentCourse.instructor?.name}</p>
                    <p className="text-sm text-gray-600">{currentCourse.instructor?.bio}</p>
                  </div>
                </div>

                <p className="text-gray-500">Select a lesson from the sidebar to start learning</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseDetail;
