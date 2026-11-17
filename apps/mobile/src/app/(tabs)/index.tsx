import { AdminHome } from '@/components/home/admin-home';
import { CreatorHome } from '@/components/home/creator-home';
import { RestaurantHome } from '@/components/home/restaurant-home';
import { useAuth } from '@/providers/auth-provider';

export default function HomeScreen() {
  const { profile } = useAuth();
  if (profile?.role === 'admin') return <AdminHome />;
  if (profile?.role === 'restaurant') return <RestaurantHome />;
  return <CreatorHome />;
}
