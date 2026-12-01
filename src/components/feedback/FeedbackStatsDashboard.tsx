import React from 'react';
import { MessageSquareText, Star, Award, TrendingUp } from 'lucide-react';
import { FeedbackStats } from '../../types/client';
import { StatCard } from '../common/StatCard';
import { StarRating } from './StarRating';

interface FeedbackStatsDashboardProps {
  stats: FeedbackStats;
  selectedRating?: string | number;
  onSelectRatingFilter?: (rating: string | number) => void;
}

export const FeedbackStatsDashboard: React.FC<FeedbackStatsDashboardProps> = ({
  stats,
  selectedRating = 'all',
  onSelectRatingFilter
}) => {
  const total = stats.total || 0;
  const avg = stats.averageRating || 0;
  const fiveStars = stats.fiveStarCount || 0;
  const fiveStarPercentage = total > 0 ? Math.round((fiveStars / total) * 100) : 0;

  // Calculate 4+5 star positive satisfaction rate
  const positiveCount = (stats.distribution?.[5] || 0) + (stats.distribution?.[4] || 0);
  const positivePercentage = total > 0 ? Math.round((positiveCount / total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Reviews"
          value={total}
          icon={<MessageSquareText className="w-5 h-5 text-[#3978F6]" />}
          subtext="Verified user & client submissions"
        />

        <div className="bg-white rounded-xl border border-[#E3E8F0] p-4.5 sm:p-5 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2.5 mb-2.5">
              <span className="text-[11px] font-semibold text-[#697386] tracking-wider uppercase">
                Average Rating
              </span>
              <div className="w-8.5 h-8.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500 shrink-0">
                <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[#202638] font-mono tracking-tight">
                {avg > 0 ? avg.toFixed(1) : '0.0'}
              </span>
              <span className="text-xs font-semibold text-[#697386]">/ 5.0</span>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <StarRating value={Math.round(avg)} size="sm" />
            <span className="text-[11px] text-[#697386] font-medium">Overall Score</span>
          </div>
        </div>

        <StatCard
          label="5-Star Reviews"
          value={fiveStars}
          icon={<Award className="w-5 h-5 text-amber-500" />}
          subtext={`${fiveStarPercentage}% of all reviews are 5-star ratings`}
          trend={{
            value: `${fiveStarPercentage}% Top`,
            isPositive: true
          }}
        />

        <StatCard
          label="Satisfaction Rate"
          value={`${positivePercentage}%`}
          icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
          subtext="4-star and 5-star positive ratings"
          trend={{
            value: total > 0 ? 'Verified' : 'Ready',
            isPositive: true
          }}
        />
      </div>

      {/* Visual Rating Breakdown */}
      <div className="bg-white rounded-xl border border-[#E3E8F0] p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-[#202638] tracking-tight">
              Rating Distribution Breakdown
            </h3>
            <p className="text-xs text-[#697386]">
              Detailed breakdown across 1 to 5 star customer ratings
            </p>
          </div>
          {onSelectRatingFilter && (
            <button
              onClick={() => onSelectRatingFilter('all')}
              className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                selectedRating === 'all'
                  ? 'bg-[#3978F6] text-white'
                  : 'text-[#3978F6] hover:bg-[#EAF1FF]'
              }`}
            >
              Show All ({total})
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = stats.distribution?.[stars as 1 | 2 | 3 | 4 | 5] || 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            const isSelected = String(selectedRating) === String(stars);

            return (
              <div
                key={stars}
                onClick={() => onSelectRatingFilter && onSelectRatingFilter(isSelected ? 'all' : stars)}
                className={`flex items-center gap-3 p-1.5 rounded-lg transition-all cursor-pointer group ${
                  isSelected ? 'bg-amber-50/80 ring-1 ring-amber-300' : 'hover:bg-slate-50'
                }`}
                title={`Filter by ${stars} Stars`}
              >
                <div className="flex items-center gap-1 w-16 shrink-0 text-xs font-semibold text-[#202638]">
                  <span>{stars}</span>
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                </div>

                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      stars >= 4
                        ? 'bg-amber-400 group-hover:bg-amber-500'
                        : stars === 3
                        ? 'bg-yellow-400 group-hover:bg-yellow-500'
                        : 'bg-slate-400 group-hover:bg-slate-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 w-20 shrink-0 text-right">
                  <span className="text-xs font-bold text-[#202638] font-mono">{count}</span>
                  <span className="text-[11px] text-[#697386] font-mono w-9">({pct}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
