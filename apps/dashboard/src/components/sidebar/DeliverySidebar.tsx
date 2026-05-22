import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import DeliveryNavigation from "./delivery/DeliveryNavigation";

const DeliverySidebar = () => {
  return (
    <SidebarNavScrollArea>
      <DeliveryNavigation />
    </SidebarNavScrollArea>
  );
};

export default DeliverySidebar;
