import { useUser } from "@clerk/expo";
import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";

import { DestinationCard, type DestinationData } from "@/components/home/destination-card";
import { HomeHeader } from "@/components/home/home-header";
import { PlanBanner } from "@/components/home/plan-banner";
import { SectionHeader } from "@/components/home/section-header";
import { TripCard, type TripCardData } from "@/components/home/trip-card";

// UI-only placeholders; real data and Unsplash/ImageKit photos come in the next step.
const trip: TripCardData = {
  title: "3 Days in Osaka",
  location: "Osaka, Japan",
  days: 3,
  costPerPerson: 540,
  image: require("../../../../assets/home/osaka.png"),
};

const destinations: DestinationData[] = [
  { name: "Santorini", country: "Greece", rating: 4.9, image: require("../../../../assets/home/santorini.png") },
  { name: "Kyoto", country: "Japan", rating: 4.8, image: require("../../../../assets/home/kyoto.png") },
  { name: "Bali", country: "Indonesia", rating: 4.7, image: require("../../../../assets/home/bali.png") },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useUser();
  const name = user?.firstName ?? user?.username;

  return (
    <ScrollView
      className="flex-1 bg-canvas"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 pb-28 pt-2"
      showsVerticalScrollIndicator={false}
    >
      <HomeHeader name={name} />
      <View className="gap-3.5 px-5">
        <PlanBanner onPress={() => { router.push("/plan"); }} />
      </View>
      <View className="gap-3.5 px-5">
        <SectionHeader title="Your trips" actionLabel="See all" />
        <TripCard trip={trip} />
      </View>
      <View className="gap-3.5">
        <View className="px-5">
          <SectionHeader title="Popular destinations" />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-3 px-5"
        >
          {destinations.map((d) => (
            <DestinationCard key={d.name} destination={d} />
          ))}
        </ScrollView>
      </View>
    </ScrollView>
  );
}
