import Course from '../models/Course.js';
import Module from '../models/Module.js';
import Lesson from '../models/Lesson.js';
import path from 'path';

// Create module
export const createModule = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const { title, description, order } = req.body;

    const course = await Course.findById(courseId);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    if (req.user && req.user.role === 'course_admin') {
      if (!course.owner || String(course.owner) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to modify modules for this course' });
      }
    }

    const moduleDoc = await Module.create({
      title,
      description,
      course: course._id,
      order: order || course.modules.length + 1
    });

    course.modules.push(moduleDoc._id);
    course.totalModules = course.modules.length;
    await course.save();

    res.status(201).json({ success: true, data: moduleDoc });
  } catch (err) {
    next(err);
  }
};

// Update module
export const updateModule = async (req, res, next) => {
  try {
    const moduleDoc = await Module.findById(req.params.moduleId);
    if (!moduleDoc) return res.status(404).json({ success: false, message: 'Module not found' });

    if (req.user && req.user.role === 'course_admin') {
      const course = await Course.findById(moduleDoc.course).select('owner');
      if (!course || !course.owner || String(course.owner) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to update this module' });
      }
    }

    Object.assign(moduleDoc, req.body);
    await moduleDoc.save();
    if (!moduleDoc) return res.status(404).json({ success: false, message: 'Module not found' });
    res.status(200).json({ success: true, data: moduleDoc });
  } catch (err) {
    next(err);
  }
};

// Delete module
export const deleteModule = async (req, res, next) => {
  try {
    const moduleDoc = await Module.findById(req.params.moduleId);
    if (!moduleDoc) return res.status(404).json({ success: false, message: 'Module not found' });

    if (req.user && req.user.role === 'course_admin') {
      const course = await Course.findById(moduleDoc.course).select('owner');
      if (!course || !course.owner || String(course.owner) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to delete this module' });
      }
    }

    // Remove lessons belonging to module (optional: could retain)
    await Lesson.deleteMany({ _id: { $in: moduleDoc.lessons } });

    // Remove from course
    await Course.findByIdAndUpdate(moduleDoc.course, { $pull: { modules: moduleDoc._id }, $inc: { totalModules: -1 } });

    await moduleDoc.deleteOne();
    res.status(200).json({ success: true, message: 'Module deleted' });
  } catch (err) {
    next(err);
  }
};

// Get modules for a course
export const getModules = async (req, res, next) => {
  try {
    const modules = await Module.find({ course: req.params.courseId })
      .populate({ path: 'lessons', select: 'title order content.type duration' })
      .sort({ order: 1 });
    res.status(200).json({ success: true, data: modules });
  } catch (err) {
    next(err);
  }
};

// Attach lesson to module
export const addLessonToModule = async (req, res, next) => {
  try {
    const { moduleId } = req.params;
    const { lessonId } = req.body;

    const moduleDoc = await Module.findById(moduleId);
    if (!moduleDoc) return res.status(404).json({ success: false, message: 'Module not found' });

    if (req.user && req.user.role === 'course_admin') {
      const course = await Course.findById(moduleDoc.course).select('owner');
      if (!course || !course.owner || String(course.owner) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to modify this module' });
      }
    }

    if (!moduleDoc.lessons.includes(lessonId)) moduleDoc.lessons.push(lessonId);
    moduleDoc.totalLessons = moduleDoc.lessons.length;
    await moduleDoc.save();

    res.status(200).json({ success: true, data: moduleDoc });
  } catch (err) {
    next(err);
  }
};
