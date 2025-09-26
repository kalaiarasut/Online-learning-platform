import React, { useEffect, useState } from 'react';
import { useCourse } from '../../context/CourseContext';
import { useAuth } from '../../context/AuthContext';

const LessonPlayer = ({ lesson, enrollment, onLessonComplete, onBookmark }) => {
  const { markLessonComplete } = useCourse();
  const { user } = useAuth();
  const [isCompleted, setIsCompleted] = useState(
    enrollment?.progress?.completedLessons?.some(cl => cl.lesson === lesson._id) || false
  );
  const [isBookmarked, setIsBookmarked] = useState(
    user?.bookmarkedLessons?.includes(lesson._id) || false
  );

  // --- YouTube play support (client-side fallback) ---
  const [ytId, setYtId] = useState(lesson?.content?.data?.videoId || null);
  const [ytPlaying, setYtPlaying] = useState(false);
  const [ytThumb, setYtThumb] = useState(
    lesson?.content?.data?.thumbnailUrl || null
  );

  const extractYouTubeVideoId = (url) => {
    if (!url || typeof url !== 'string') return null;
    const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
  };

  useEffect(() => {
    // Reset playback state on lesson change and derive videoId if missing
    setYtPlaying(false);
    const content = lesson?.content?.data || {};
    if (content.videoId) {
      setYtId(content.videoId);
      // Prefer server-provided thumbnail if present; else build from ID
      setYtThumb(content.thumbnailUrl || `https://img.youtube.com/vi/${content.videoId}/maxresdefault.jpg`);
    } else if (content.youtubeUrl) {
      const id = extractYouTubeVideoId(content.youtubeUrl);
      if (id) setYtId(id);
      else setYtId(null);
      // Build thumbnail from parsed id (if available)
      if (id) setYtThumb(`https://img.youtube.com/vi/${id}/maxresdefault.jpg`);
      else setYtThumb(null);
    } else {
      setYtId(null);
      setYtThumb(null);
    }
  }, [lesson?._id]);

  const handleThumbError = (e) => {
    // Fallback chain: maxresdefault -> hqdefault -> mqdefault
    if (!ytId) return;
    const current = e?.target?.src || '';
    if (current.includes('maxresdefault')) {
      setYtThumb(`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`);
    } else if (current.includes('hqdefault')) {
      setYtThumb(`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`);
    }
  };

  const handleYouTubePlay = () => {
    const content = lesson?.content?.data || {};
    if (ytId) {
      setYtPlaying(true);
      return;
    }
    if (content.youtubeUrl) {
      const id = extractYouTubeVideoId(content.youtubeUrl);
      if (id) {
        setYtId(id);
        setYtPlaying(true);
        return;
      }
      // Fallback: open original URL if we cannot parse the ID
      try {
        window.open(content.youtubeUrl, '_blank', 'noopener,noreferrer');
      } catch (_) { /* noop */ }
    }
  };

  const handleMarkComplete = async () => {
    if (enrollment && !isCompleted) {
      const result = await markLessonComplete(enrollment.course._id, lesson._id);
      if (result.success) {
        setIsCompleted(true);
        onLessonComplete && onLessonComplete(lesson._id);
      }
    }
  };

  const handleBookmark = async () => {
    if (onBookmark) {
      const success = await onBookmark(lesson._id, !isBookmarked);
      if (success) {
        setIsBookmarked(!isBookmarked);
      }
    }
  };

  const renderContent = () => {
    if (!lesson.content) {
      return (
        <div className="bg-gray-100 rounded-lg p-8 text-center">
          <p className="text-gray-500">Content not available</p>
        </div>
      );
    }

    switch (lesson.content.type) {
      case 'video':
        return (
          <div className="relative bg-black rounded-lg overflow-hidden">
            <div className="aspect-video">
              {lesson.content.data?.videoUrl ? (
                <video
                  controls
                  className="w-full h-full"
                  poster="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800"
                >
                  <source src={lesson.content.data.videoUrl} type="video/mp4" />
                  <p className="text-white p-4">Your browser does not support the video tag.</p>
                </video>
              ) : (
                <div className="flex items-center justify-center h-96 bg-gray-900 text-white">
                  <div className="text-center">
                    <svg className="mx-auto h-16 w-16 mb-4" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                    </svg>
                    <p className="text-lg">Video Lesson</p>
                    <p className="text-sm text-gray-300 mt-2">
                      Duration: {lesson.duration || lesson.content.data?.duration || 0} minutes
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 'youtube':
        return (
          <div className="relative bg-black rounded-lg overflow-hidden">
            <div className="aspect-video">
              {(ytId && ytPlaying) ? (
                <iframe
                  src={`https://www.youtube.com/embed/${ytId}?autoplay=1`}
                  title={lesson.title}
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full"
                />
              ) : ytId ? (
                // Show a clickable overlay that starts playback
                <button
                  type="button"
                  onClick={handleYouTubePlay}
                  className="relative w-full h-full text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Play YouTube video"
                >
                  {/* Thumbnail background */}
                  {ytThumb && (
                    <img
                      src={ytThumb}
                      alt={lesson.title || 'YouTube thumbnail'}
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={handleThumbError}
                    />
                  )}
                  {/* Dark gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/60" />
                  {/* Centered play control */}
                  <div className="relative z-10 w-full h-full flex flex-col items-center justify-center">
                    <div className="flex items-center justify-center w-16 h-16 rounded-full bg-white/90 hover:bg-white transition ring-1 ring-black/10 shadow">
                      <svg className="w-8 h-8 text-black" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M6.5 5.5a1 1 0 011.555-.832l6 4a1 1 0 010 1.664l-6 4A1 1 0 016.5 13.5v-8z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="mt-3 text-lg font-medium drop-shadow">YouTube Video Lesson</p>
                    <p className="text-sm text-gray-200">Click to play</p>
                  </div>
                </button>
              ) : (
                // No ID and cannot infer yet — show generic panel clickable to try playing/opening URL
                <button
                  type="button"
                  onClick={handleYouTubePlay}
                  className="w-full h-full flex flex-col items-center justify-center text-white bg-gray-900"
                  aria-label="Open YouTube video"
                >
                  <div className="flex items-center justify-center w-16 h-16 rounded-full bg-white/20">
                    <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M6.5 5.5a1 1 0 011.555-.832l6 4a1 1 0 010 1.664l-6 4A1 1 0 016.5 13.5v-8z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <p className="mt-3 text-lg">YouTube Video Lesson</p>
                  <p className="text-sm text-gray-300">Duration: {lesson.duration || 0} minutes</p>
                </button>
              )}
            </div>
          </div>
        );

      case 'text':
        return (
          <div className="bg-white rounded-lg p-6 prose max-w-none">
            {lesson.content.data?.htmlContent ? (
              <div dangerouslySetInnerHTML={{ __html: lesson.content.data.htmlContent }} />
            ) : (
              <div>
                <h3 className="text-xl font-semibold mb-4">{lesson.title}</h3>
                <p className="text-gray-700 leading-relaxed">{lesson.description}</p>
                <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                  <p className="text-blue-800">
                    This is a text-based lesson. The full content would be displayed here in a real implementation.
                  </p>
                </div>
              </div>
            )}
          </div>
        );

      case 'quiz':
        return (
          <div className="bg-white rounded-lg p-6">
            <h3 className="text-xl font-semibold mb-4">Quiz: {lesson.title}</h3>
            <div className="space-y-4">
              {lesson.content.data?.questions?.map((question, index) => (
                <div key={index} className="p-4 border rounded-lg">
                  <p className="font-medium mb-3">{question.question}</p>
                  <div className="space-y-2">
                    {question.options?.map((option, optIndex) => (
                      <label key={optIndex} className="flex items-center space-x-2">
                        <input type="radio" name={`question-${index}`} value={optIndex} />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )) || (
                <div className="p-4 bg-yellow-50 rounded-lg">
                  <p className="text-yellow-800">Quiz content will be available soon.</p>
                </div>
              )}
            </div>
          </div>
        );

      default:
        return (
          <div className="bg-gray-100 rounded-lg p-8 text-center">
            <p className="text-gray-500">Unsupported content type: {lesson.content.type}</p>
          </div>
        );
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border">
      {/* Lesson Header */}
      <div className="p-6 border-b">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center space-x-3 mb-2">
              <h2 className="text-2xl font-bold text-gray-900">{lesson.title}</h2>
              {isCompleted && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                  <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  Completed
                </span>
              )}
            </div>
            <p className="text-gray-600">{lesson.description}</p>
            <div className="flex items-center space-x-4 mt-3 text-sm text-gray-500">
              <span>Duration: {lesson.duration || 0} minutes</span>
              <span>•</span>
              <span>Lesson {lesson.order}</span>
              {lesson.isPreview && (
                <>
                  <span>•</span>
                  <span className="text-blue-600 font-medium">Free Preview</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2 ml-4">
            {/* Bookmark Button */}
            <button
              onClick={handleBookmark}
              className={`p-2 rounded-lg border ${
                isBookmarked
                  ? 'bg-yellow-50 border-yellow-200 text-yellow-600'
                  : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
              title={isBookmarked ? 'Remove bookmark' : 'Add bookmark'}
            >
              <svg className="w-5 h-5" fill={isBookmarked ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
              </svg>
            </button>

            {/* Mark Complete Button */}
            {enrollment && !isCompleted && (
              <button
                onClick={handleMarkComplete}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium"
              >
                Mark Complete
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Lesson Content */}
      <div className="p-6">
        {renderContent()}
      </div>

      {/* Lesson Resources */}
      {lesson.resources && lesson.resources.length > 0 && (
        <div className="p-6 border-t bg-gray-50">
          <h4 className="text-lg font-semibold mb-3">Resources</h4>
          <div className="space-y-2">
            {lesson.resources.map((resource, index) => (
              <a
                key={index}
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center space-x-2 text-blue-600 hover:text-blue-800"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span>{resource.title}</span>
                <span className="text-xs text-gray-500">({resource.type})</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default LessonPlayer;
