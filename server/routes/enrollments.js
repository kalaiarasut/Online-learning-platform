import express from 'express';
import {
  enrollInCourse,
  getUserEnrollments,
  getEnrollmentDetails,
  markLessonComplete,
  updateCurrentLesson,
  unenrollFromCourse
} from '../controllers/enrollmentController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// All enrollment routes require authentication
router.use(protect);

router.get('/', getUserEnrollments);
router.post('/:courseId', enrollInCourse);
router.get('/:courseId', getEnrollmentDetails);
router.put('/:courseId/lessons/:lessonId/complete', markLessonComplete);
router.put('/:courseId/current-lesson/:lessonId', updateCurrentLesson);
router.delete('/:courseId', unenrollFromCourse);

export default router;
