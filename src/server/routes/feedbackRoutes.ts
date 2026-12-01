import { Router, Request, Response } from 'express';
import { storage } from '../storage.js';
import { AuthenticatedRequest, requireAuth } from '../auth.js';
import {
  getPostgresPool,
  getPostgresFeedbacks,
  getPostgresFeedbackStats,
  createPostgresFeedback,
  deletePostgresFeedback,
  checkDuplicatePostgresFeedback,
  getPostgresSession
} from '../postgres.js';

const router = Router();

// Helper to extract authenticated user optionally (for guest or user submissions)
async function extractOptionalUser(req: Request) {
  let token = req.cookies?.recruitai_session;
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) return null;

  try {
    const pool = getPostgresPool();
    if (pool) {
      const auth = await getPostgresSession(token);
      return auth ? auth.user : null;
    }
    const session = storage.getSession(token);
    if (!session) return null;
    return storage.getUserById(session.userId) || null;
  } catch {
    return null;
  }
}

// GET /api/feedback/stats - Overall stats for dashboard overview
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const pool = getPostgresPool();
    if (pool) {
      const stats = await getPostgresFeedbackStats();
      return res.json(stats);
    }

    const stats = storage.getFeedbackStats();
    return res.json(stats);
  } catch (error: any) {
    console.error('Error fetching feedback stats:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch feedback statistics.' });
  }
});

// GET /api/feedback - List reviews with search, filter, sorting, pagination
router.get('/', async (req: Request, res: Response) => {
  try {
    const { search, rating, sort, page = '1', limit = '12' } = req.query;

    const parsedRating = rating && rating !== 'all' ? parseInt(rating as string, 10) : undefined;
    const sortOrder = sort === 'oldest' ? 'oldest' : 'newest';
    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const pageLimit = Math.min(50, Math.max(1, parseInt(limit as string, 10) || 12));
    const offset = (pageNum - 1) * pageLimit;

    const pool = getPostgresPool();
    if (pool) {
      const { feedbacks, total } = await getPostgresFeedbacks({
        search: typeof search === 'string' ? search : undefined,
        rating: parsedRating,
        sort: sortOrder,
        limit: pageLimit,
        offset
      });

      return res.json({
        feedbacks,
        total,
        page: pageNum,
        limit: pageLimit,
        totalPages: Math.ceil(total / pageLimit) || 1
      });
    }

    // Storage fallback
    const all = storage.getFeedbacks({
      search: typeof search === 'string' ? search : undefined,
      rating: parsedRating,
      sort: sortOrder
    });

    const total = all.length;
    const paginated = all.slice(offset, offset + pageLimit);

    return res.json({
      feedbacks: paginated,
      total,
      page: pageNum,
      limit: pageLimit,
      totalPages: Math.ceil(total / pageLimit) || 1
    });
  } catch (error: any) {
    console.error('Error listing feedbacks:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch feedback reviews.' });
  }
});

// POST /api/feedback - Submit new feedback review
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, email, rating, message } = req.body;

    // 1. Validate name
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please provide your name (at least 2 characters).' });
    }
    if (name.trim().length > 100) {
      return res.status(400).json({ error: 'Name must not exceed 100 characters.' });
    }

    // 2. Validate email
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // 3. Validate star rating (1 to 5)
    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5 stars.' });
    }

    // 4. Validate message
    if (!message || typeof message !== 'string' || message.trim().length < 5) {
      return res.status(400).json({ error: 'Please provide a feedback message (at least 5 characters).' });
    }
    if (message.trim().length > 2000) {
      return res.status(400).json({ error: 'Feedback message cannot exceed 2000 characters.' });
    }

    // Optional user attachment if authenticated
    const currentUser = await extractOptionalUser(req);
    const userId = currentUser ? currentUser.id : null;

    const pool = getPostgresPool();

    // 5. Duplicate Submission Prevention
    if (pool) {
      const isDuplicate = await checkDuplicatePostgresFeedback(email, message);
      if (isDuplicate) {
        return res.status(429).json({
          error: 'You have recently submitted this review or submitted multiple reviews too quickly. Thank you for your feedback!'
        });
      }

      const feedback = await createPostgresFeedback({
        name: name.trim(),
        email: email.trim(),
        rating: numericRating,
        message: message.trim(),
        userId
      });

      if (userId) {
        storage.logActivity(
          userId,
          'feedback_submitted',
          'Feedback Submitted',
          `${name.trim()} submitted a ${numericRating}-star review`,
          name.trim()
        );
      }

      return res.status(201).json({
        success: true,
        message: 'Thank you! Your feedback has been submitted successfully.',
        feedback
      });
    }

    // Storage fallback
    const isDuplicate = storage.checkDuplicateFeedback(email, message);
    if (isDuplicate) {
      return res.status(429).json({
        error: 'You have recently submitted this review. Thank you for your feedback!'
      });
    }

    const feedback = storage.createFeedback({
      name: name.trim(),
      email: email.trim(),
      rating: numericRating,
      message: message.trim(),
      userId
    });

    if (userId) {
      storage.logActivity(
        userId,
        'feedback_submitted',
        'Feedback Submitted',
        `${name.trim()} submitted a ${numericRating}-star review`,
        name.trim()
      );
    }

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your feedback has been submitted successfully.',
      feedback
    });
  } catch (error: any) {
    console.error('Error submitting feedback:', error);
    return res.status(500).json({ error: error.message || 'Failed to submit feedback.' });
  }
});

// DELETE /api/feedback/:id - Delete inappropriate review (Authorized Admin or Workspace Recruiter)
router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const feedbackId = req.params.id;
    if (!feedbackId) {
      return res.status(400).json({ error: 'Feedback ID is required.' });
    }

    const user = req.user!;
    const userRole = (user.role || '').toLowerCase();
    const userEmail = (user.email || '').toLowerCase();

    // Check Admin or Authorized Management Role
    const isAuthorized =
      userRole.includes('admin') ||
      userEmail.includes('admin') ||
      userRole.includes('recruiter') ||
      userRole.includes('manager') ||
      userRole.includes('lead');

    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized. Admin permissions required to remove reviews.' });
    }

    const pool = getPostgresPool();
    if (pool) {
      const deleted = await deletePostgresFeedback(feedbackId);
      if (!deleted) {
        return res.status(404).json({ error: 'Feedback review not found or already deleted.' });
      }

      storage.logActivity(
        user.id,
        'job_updated',
        'Review Removed',
        `Admin ${user.name} removed feedback #${feedbackId}`,
        user.name
      );

      return res.json({ success: true, message: 'Feedback review deleted successfully.' });
    }

    // Storage fallback
    const deleted = storage.deleteFeedback(feedbackId);
    if (!deleted) {
      return res.status(404).json({ error: 'Feedback review not found or already deleted.' });
    }

    return res.json({ success: true, message: 'Feedback review deleted successfully.' });
  } catch (error: any) {
    console.error('Error deleting feedback:', error);
    return res.status(500).json({ error: error.message || 'Failed to delete feedback.' });
  }
});

export default router;
