import React, { useEffect } from 'react';
import { TimeBlockGrid } from './TimeBlockGrid.tsx';
import { OnlineRequestsTab } from './OnlineRequestsTab';
import { CanceledWithoutReplacementTab } from './CanceledWithoutReplacementTab';
import { useClinic } from '../../context/ClinicContext';
import { useHashRoute } from '../../router/hashRouter';

export const AppointmentsView: React.FC = () => {
  const [route] = useHashRoute();
  const { appointmentsTab, setAppointmentsTab } = useClinic();

  // Sync tab from URL if present
  useEffect(() => {
    if (route.secretary?.category === 'appointments' && route.secretary?.subOption) {
      const sub = route.secretary.subOption;
      if (sub === 'online_requests' || sub === 'requests') {
        if (appointmentsTab !== 'online_requests') setAppointmentsTab('online_requests');
      } else if (sub === 'canceled_no_replacement' || sub === 'canceled') {
        if (appointmentsTab !== 'canceled_no_replacement') setAppointmentsTab('canceled_no_replacement');
      } else if (sub === 'schedule') {
        if (appointmentsTab !== 'schedule') setAppointmentsTab('schedule');
      }
    }
  }, [route.secretary?.category, route.secretary?.subOption, appointmentsTab, setAppointmentsTab]);

  const activeTab = appointmentsTab;

  return (
    <div className="space-y-6 pb-12">
      {/* Sub-view Content rendered directly from sidebar navigation */}
      {activeTab === 'schedule' && <TimeBlockGrid />}
      {activeTab === 'online_requests' && <OnlineRequestsTab />}
      {activeTab === 'canceled_no_replacement' && <CanceledWithoutReplacementTab />}
    </div>
  );
};
