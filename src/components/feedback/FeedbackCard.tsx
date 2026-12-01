import React from 'react';
import { Trash2, CheckCircle2, Calendar, Quote } from 'lucide-react';
import { Feedback } from '../../types/client';
import { StarRating } from './StarRating';

interface FeedbackCardProps {
  feedback: Feedback;
  canDelete?: boolean;
  onDelete?: (feedback: Feedback) => void;
}

export const FeedbackCard: React.FC<FeedbackCardProps> = ({
  feedback,
  canDelete = false,
  onDelete
}) => {
  // Generate consistent avatar color based on user name
  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const getAvatarBg = (name: string) => {
    const colors = [
      'bg-blue-600',
      'bg-indigo-600',
      'bg-violet-600',
      'bg-emerald-600',
      'bg-teal-600',
      'bg-cyan-700',
      'bg-rose-600'
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return 'Recent';
    }
  };

  return (
    <div className="bg-white rounded-xl border border-[#E3E8F0] p-5 shadow-2xs hover:shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between group">
      <div>
        {/* Header: User Profile & Rating & Delete Action */}
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-2xs ${getAvatarBg(
                feedback.name
              )}`}
            >
              {getInitials(feedback.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="text-sm font-semibold text-[#202638] truncate tracking-tight">
                  {feedback.name}
                </h4>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  Verified Reviewer
                </span>
              </div>
              <p className="text-xs text-[#697386] truncate">{feedback.email}</p>
            </div>
          </div>

          {canDelete && onDelete && (
            <button
              onClick={() => onDelete(feedback)}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0 opacity-80 group-hover:opacity-100"
              title="Delete review (Admin action)"
              aria-label="Delete review"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Rating and Date */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
          <StarRating value={feedback.rating} size="sm" />
          <div className="flex items-center gap-1 text-xs text-[#697386] shrink-0">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatDate(feedback.createdAt)}</span>
          </div>
        </div>

        {/* Review Message Body */}
        <div className="relative">
          <Quote className="w-5 h-5 text-slate-200 absolute -top-1 -left-1 -z-0 opacity-40" />
          <p className="text-sm text-[#202638] leading-relaxed whitespace-pre-line relative z-10 break-words">
            "{feedback.message}"
          </p>
        </div>
      </div>

      {/* Card Footer Tag */}
      <div className="mt-4 pt-3 border-t border-slate-100/80 flex items-center justify-between text-[11px] text-[#697386]">
        <span className="font-mono text-[10px] text-slate-400">ID: {feedback.id.slice(0, 10)}</span>
        <span className="font-medium text-slate-500">
          {feedback.rating === 5 ? '★ 5.0 Top Rated' : `${feedback.rating}.0 / 5.0 Rating`}
        </span>
      </div>
    </div>
  );
};
