import React, { useState } from 'react';
import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number; // 0 to 5
  onChange?: (rating: number) => void;
  interactive?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

const RATING_DESCRIPTIONS: Record<number, string> = {
  1: 'Poor – Needs significant improvement',
  2: 'Fair – Below expectations',
  3: 'Good – Satisfactory experience',
  4: 'Very Good – Exceeded expectations',
  5: 'Excellent – Outstanding ATS experience!'
};

export const StarRating: React.FC<StarRatingProps> = ({
  value,
  onChange,
  interactive = false,
  size = 'md',
  showLabel = false
}) => {
  const [hoverRating, setHoverRating] = useState<number | null>(null);

  const activeRating = interactive && hoverRating !== null ? hoverRating : value;

  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-7 h-7'
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1 select-none">
        {[1, 2, 3, 4, 5].map((star) => {
          const isFilled = star <= activeRating;
          return (
            <button
              key={star}
              type="button"
              disabled={!interactive}
              onClick={() => interactive && onChange && onChange(star)}
              onMouseEnter={() => interactive && setHoverRating(star)}
              onMouseLeave={() => interactive && setHoverRating(null)}
              className={`transition-all duration-150 p-0.5 rounded ${
                interactive
                  ? 'cursor-pointer hover:scale-115 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400'
                  : 'cursor-default'
              }`}
              title={interactive ? `${star} Star${star > 1 ? 's' : ''}` : undefined}
              aria-label={`${star} Star${star > 1 ? 's' : ''}`}
            >
              <Star
                className={`${sizeClasses[size]} transition-colors duration-150 ${
                  isFilled
                    ? 'text-amber-400 fill-amber-400 drop-shadow-xs'
                    : 'text-slate-300 fill-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {showLabel && activeRating > 0 && (
        <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200/60 px-2.5 py-1 rounded-md inline-block w-fit">
          {RATING_DESCRIPTIONS[activeRating] || `${activeRating} out of 5 stars`}
        </span>
      )}
    </div>
  );
};
