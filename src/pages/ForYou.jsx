import React, { useEffect, useState } from "react";
import Card from "../components/Card";
import api from "../services/apiClient";
import { FaSpinner } from "react-icons/fa";

const ForYou = () => {
  const [dailyMix, setDailyMix] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      setLoading(true);
      try {
        const { dailyMix: mix, recommendations: recs } = await api.getForYouData();
        if (isMounted) {
          setDailyMix(mix || []);
          setRecommendations(recs || []);
        }
      } catch (error) {
        console.error("Failed to fetch For You data:", error);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="flex flex-col h-full flex-1 overflow-y-auto bg-background pb-24 md:pb-0">
      <div className="p-6 md:p-8 mb-20">
        <h1 className="text-3xl font-bold text-white mb-2">For You</h1>
        <p className="text-gray-400 mb-8">Personalized music selections based on your vibe.</p>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <FaSpinner className="animate-spin text-primary text-4xl" />
          </div>
        ) : (
          <div className="space-y-10">
            {/* Daily Mix */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Daily Mix</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {dailyMix.slice(0, 10).map((song) => (
                  <Card key={song.id} songData={song} />
                ))}
              </div>
            </section>

            {/* Recommendations */}
            {recommendations.length > 0 && (
              <section>
                <h2 className="text-2xl font-bold text-white mb-4">Trending Recommendations</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {recommendations.slice(0, 10).map((song) => (
                    <Card key={song.id} songData={song} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ForYou;
