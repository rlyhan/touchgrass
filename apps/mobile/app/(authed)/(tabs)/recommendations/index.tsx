import { router, type Href } from "expo-router"
import { useEffect, useMemo } from "react"
import { ActivityIndicator, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { GrassLogo } from "@/components/icons/grass-logo"
import { TopPatternsSection } from "@/components/patterns/top-patterns-section"
import { ActivityListScreen } from "@/components/activities/activity-list-screen"
import { PrimaryButton } from "@/components/ui/primary-button"
import { ONBOARDING_ROUTES } from "@/lib/onboarding/routes"
import { getCachedPatternWeights } from "@/lib/patterns/cache"
import { ProfileNotFoundError, UnauthenticatedError } from "@/lib/recommendations/api"
import { useRecommendations } from "@/lib/recommendations/recommendation-store"
import { colors } from "@/lib/theme/colors"
import type { Activity } from "@touchgrass/types"

const EMPTY_RECOMMENDATIONS: Activity[] = []

export default function RecommendationsPage() {
  const { data, status, isFetching, error, refetch } = useRecommendations()
  const recommendations = data?.recommendations ?? EMPTY_RECOMMENDATIONS

  const redirecting = error instanceof UnauthenticatedError || error instanceof ProfileNotFoundError

  useEffect(() => {
    if (error instanceof UnauthenticatedError) router.replace("/sign-in" as Href)
    // The user is authenticated but has no profile, most likely because onboarding was interrupted
    // before profile creation completed. Send them back to finish it rather than to a dead-end error.
    if (error instanceof ProfileNotFoundError) router.replace(ONBOARDING_ROUTES.basicDetails as Href)
  }, [error])
  const patternWeights = getCachedPatternWeights()

  const listHeader = useMemo(
    () => (
      <>
        {patternWeights ? (
          <View className="mt-10">
            <TopPatternsSection patternWeights={patternWeights} />
          </View>
        ) : null}
        <Text className="mb-8 mt-4 text-3xl font-bold tracking-tight text-gray-900">
          Your recommendations
        </Text>
      </>
    ),
    [patternWeights],
  )

  if (status !== "success") {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
        <View className="flex-1 items-center justify-center px-8">
          <GrassLogo />
          {status === "pending" || isFetching || redirecting ? (
            <ActivityIndicator
              size="large"
              color={colors.warm.spinner}
              className="mt-10"
            />
          ) : (
            <>
              <Text className="mt-10 text-center text-xl font-semibold text-gray-900">
                Couldn&apos;t load your recommendations.
              </Text>
              <View className="mt-8 w-full">
                <PrimaryButton label="Try again" onPress={() => refetch()} />
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    )
  }

  return (
    <ActivityListScreen
      activities={recommendations}
      header={listHeader}
      footer={
        <PrimaryButton
          label="Browse more activities"
          onPress={() => router.push("/browse" as Href)}
        />
      }
    />
  )
}
