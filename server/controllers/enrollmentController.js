import Enrollment from '../models/Enrollment.js';
import Course from '../models/Course.js';
import Lesson from '../models/Lesson.js';
import Payment from '../models/Payment.js';

// @desc    Enroll in a course
// @route   POST /api/enrollments/:courseId
// @access  Private
export const enrollInCourse = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const studentId = req.user._id;

    // Check if course exists
    const course = await Course.findById(courseId);
    if (!course || !course.isPublished) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    // Prevent direct enrollment in paid course without successful payment
    if (course.price > 0) {
      const paidPayment = await Payment.findOne({ user: studentId, course: courseId, status: 'paid' });
      if (!paidPayment) {
        return res.status(402).json({ // 402 Payment Required semantic
          success: false,
          message: 'Payment required before enrollment'
        });
      }
    }

    // Check if already enrolled
    const existingEnrollment = await Enrollment.findOne({
      student: studentId,
      course: courseId
    });

    if (existingEnrollment) {
      return res.status(400).json({
        success: false,
        message: 'Already enrolled in this course'
      });
    }

    // Get first lesson for current lesson
    const firstLesson = await Lesson.findOne({ course: courseId }).sort({ order: 1 });

    // Create enrollment
    const enrollment = await Enrollment.create({
      student: studentId,
      course: courseId,
      progress: {
        currentLesson: firstLesson?._id || null,
        progressPercentage: 0,
        completedLessons: []
      }
    });

    // Update course enrollment count
    await Course.findByIdAndUpdate(courseId, {
      $inc: { totalEnrollments: 1 },
      $addToSet: { enrolledStudents: studentId }
    });

    res.status(201).json({
      success: true,
      message: 'Successfully enrolled in course',
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user enrollments
// @route   GET /api/enrollments
// @access  Private
export const getUserEnrollments = async (req, res, next) => {
  try {
    const enrollments = await Enrollment.find({ student: req.user._id })
      .populate({
        path: 'course',
        select: 'title description thumbnail category level duration totalLessons instructor price'
      })
      .populate({
        path: 'progress.currentLesson',
        select: 'title order'
      })
      .sort({ enrolledAt: -1 });

    res.status(200).json({
      success: true,
      count: enrollments.length,
      data: enrollments
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get enrollment details for a specific course
// @route   GET /api/enrollments/:courseId
// @access  Private
export const getEnrollmentDetails = async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findOne({
      student: req.user._id,
      course: req.params.courseId
    })
      .populate({
        path: 'course',
        populate: {
          path: 'lessons',
          select: 'title description duration order isPreview content.type',
          options: { sort: { order: 1 } }
        }
      })
      .populate({
        path: 'progress.completedLessons.lesson',
        select: 'title order'
      })
      .populate({
        path: 'progress.currentLesson',
        select: 'title order content'
      });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    res.status(200).json({
      success: true,
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update lesson progress
// @route   PUT /api/enrollments/:courseId/lessons/:lessonId/complete
// @access  Private
export const markLessonComplete = async (req, res, next) => {
  try {
    const { courseId, lessonId } = req.params;
    const studentId = req.user._id;

    // Find enrollment
    const enrollment = await Enrollment.findOne({
      student: studentId,
      course: courseId
    });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check if lesson is already completed
    const isAlreadyCompleted = enrollment.progress.completedLessons.some(
      cl => cl.lesson.toString() === lessonId
    );

    if (!isAlreadyCompleted) {
      // Add to completed lessons
      enrollment.progress.completedLessons.push({
        lesson: lessonId,
        completedAt: new Date()
      });

      // Get total lessons in course
      const totalLessons = await Lesson.countDocuments({ course: courseId });
      
      // Calculate progress percentage
      const completedCount = enrollment.progress.completedLessons.length;
      const progressPercentage = Math.round((completedCount / totalLessons) * 100);
      enrollment.progress.progressPercentage = progressPercentage;

      // Check if course is completed
      if (progressPercentage === 100) {
        enrollment.isCompleted = true;
        enrollment.completedAt = new Date();
      }

      // Update current lesson to next lesson
      const currentLessonOrder = await Lesson.findById(lessonId).select('order');
      const nextLesson = await Lesson.findOne({
        course: courseId,
        order: { $gt: currentLessonOrder.order }
      }).sort({ order: 1 });

      if (nextLesson) {
        enrollment.progress.currentLesson = nextLesson._id;
      }

      enrollment.lastAccessedAt = new Date();
      await enrollment.save();
    }

    res.status(200).json({
      success: true,
      message: 'Lesson marked as complete',
      data: {
        progressPercentage: enrollment.progress.progressPercentage,
        isCompleted: enrollment.isCompleted
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update current lesson
// @route   PUT /api/enrollments/:courseId/current-lesson/:lessonId
// @access  Private
export const updateCurrentLesson = async (req, res, next) => {
  try {
    const { courseId, lessonId } = req.params;
    const studentId = req.user._id;

    const enrollment = await Enrollment.findOneAndUpdate(
      { student: studentId, course: courseId },
      { 
        'progress.currentLesson': lessonId,
        lastAccessedAt: new Date()
      },
      { new: true }
    );

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Current lesson updated',
      data: enrollment.progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Unenroll (drop) from a course
// @route   DELETE /api/enrollments/:courseId
// @access  Private
export const unenrollFromCourse = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const studentId = req.user._id;

    const enrollment = await Enrollment.findOne({ student: studentId, course: courseId });
    if (!enrollment) {
      return res.status(404).json({ success:false, message:'Enrollment not found' });
    }

    // Remove enrollment
    await Enrollment.deleteOne({ _id: enrollment._id });

    // Update course counts & enrolledStudents list
    await Course.findByIdAndUpdate(courseId, {
      $pull: { enrolledStudents: studentId },
      $inc: { totalEnrollments: -1 }
    });

    res.status(200).json({ success:true, message:'Successfully unenrolled from course' });
  } catch (error) { next(error); }
};
