import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { StarRating } from './StarRating';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../api/client';
import { Feedback } from '../../types/client';
import { Send, AlertCircle, CheckCircle2 } from 'lucide-react';

interface FeedbackFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newFeedback: Feedback) => void;
}

export const FeedbackFormModal: React.FC<FeedbackFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Auto-fill from user profile when opened
  useEffect(() => {
    if (isOpen) {
      if (user) {
        setName(user.name || '');
        setEmail(user.email || '');
      } else {
        setName('');
        setEmail('');
      }
      setRating(5);
      setMessage('');
      setFormError(null);
    }
  }, [isOpen, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Frontend validation
    if (!name.trim() || name.trim().length < 2) {
      setFormError('Please enter your full name (at least 2 characters).');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    if (rating < 1 || rating > 5) {
      setFormError('Please select a star rating between 1 and 5 stars.');
      return;
    }

    if (!message.trim() || message.trim().length < 5) {
      setFormError('Please write your review feedback (at least 5 characters).');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.submitFeedback({
        name: name.trim(),
        email: email.trim(),
        rating,
        message: message.trim()
      });

      addToast('success', 'Review Submitted', 'Thank you! Your feedback has been published.');
      onSuccess(res.feedback);
      onClose();
    } catch (err: any) {
      const errMsg = err?.message || err?.error || 'Failed to submit feedback. Please try again.';
      setFormError(errMsg);
      addToast('error', 'Submission Failed', errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Submit Customer Review & Feedback"
      subtitle="Share your experience with RecruitAI to help us enhance our recruiting workspace."
      maxWidth="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            icon={<Send className="w-3.5 h-3.5" />}
          >
            Submit Feedback
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <p className="leading-snug">{formError}</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#202638] mb-1">
              Your Name <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Alex Morgan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202638] mb-1">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <Input
              type="email"
              placeholder="e.g. alex@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>
        </div>

        {/* Interactive Star Rating Selector */}
        <div className="bg-[#F8FAFD] border border-[#E3E8F0] p-4 rounded-xl space-y-2">
          <label className="block text-xs font-semibold text-[#202638]">
            Star Rating <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center justify-between">
            <StarRating
              value={rating}
              onChange={(newRating) => setRating(newRating)}
              interactive={true}
              size="lg"
              showLabel={true}
            />
          </div>
          <p className="text-[11px] text-[#697386]">
            Click a star to choose your rating (1 to 5 stars).
          </p>
        </div>

        {/* Feedback Message */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-[#202638]">
              Feedback Message <span className="text-rose-500">*</span>
            </label>
            <span
              className={`text-[11px] font-mono ${
                message.length > 1800 ? 'text-amber-600 font-bold' : 'text-[#697386]'
              }`}
            >
              {message.length} / 2,000
            </span>
          </div>
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={isSubmitting}
            maxLength={2000}
            placeholder="Share your experience using RecruitAI, candidate matching accuracy, interview question generator, or feature suggestions..."
            className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-lg border border-[#E3E8F0] bg-white text-[#202638] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3978F6] focus:border-transparent transition-all resize-none"
            required
          />
        </div>

        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-blue-50/60 border border-blue-100 text-[11px] text-[#3978F6]">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3978F6]" />
          <span>Your review will be stored permanently in our database and visible on the reviews wall.</span>
        </div>
      </form>
    </Modal>
  );
};
