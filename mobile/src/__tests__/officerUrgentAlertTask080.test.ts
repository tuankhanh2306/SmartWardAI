import { describe, expect, it } from 'vitest';
import {
  classifyUrgencyReason,
  extractUrgentAlertClusterCode,
  isUrgentUnclaimedIncident,
} from '../core/officerIncidentUtils';
import type { IssueClusterDto } from '../types/api.types';

function makeCluster(partial: Partial<IssueClusterDto>): IssueClusterDto {
  return {
    id: '1',
    clusterCode: 'CLUST-TEST-080',
    category: 'ROAD_DAMAGE',
    centroidLatitude: 10.3865,
    centroidLongitude: 105.4352,
    title: 'Sự cố hiện trường',
    descriptionSummary: '',
    status: 'OPEN',
    reportCount: 1,
    createdAt: new Date().toISOString(),
    lastReportAt: new Date().toISOString(),
    ...partial,
  };
}

describe('TASK-080: Officer urgent alert classification & push routing', () => {
  it('detects traffic accident, injury, electrical hazard, and storm/flood/collapse emergencies', () => {
    expect(
      classifyUrgencyReason(makeCluster({ category: 'TRAFFIC_ACCIDENT', title: 'Va chạm xe' }))
    ).toBe('Tai nạn giao thông');

    expect(
      classifyUrgencyReason(
        makeCluster({ category: 'ORDER_SECURITY', title: 'Có người bị thương nằm ở lề đường' })
      )
    ).toBe('Có người bị thương / cần cứu hộ');

    expect(
      classifyUrgencyReason(
        makeCluster({
          category: 'LIGHTING_ELECTRICAL',
          title: 'Đứt dây điện rơi xuống mặt đường đang phóng tia lửa',
        })
      )
    ).toBe('Sự cố điện nguy hiểm');

    expect(
      classifyUrgencyReason(
        makeCluster({
          category: 'FLOODING',
          title: 'Sập nhà kho sau mưa bão và ngập sâu nước xiết',
        })
      )
    ).toBe('Bão / ngập sâu / sập đổ');

    expect(
      classifyUrgencyReason(
        makeCluster({ category: 'ROAD_DAMAGE', title: 'Ổ gà nhỏ trước cổng chợ' })
      )
    ).toBeNull();
  });

  it('marks only OPEN urgent hazards as unclaimed urgent items', () => {
    const openElectric = makeCluster({
      category: 'LIGHTING_ELECTRICAL',
      title: 'Chập điện trụ đèn góc ngã tư',
      status: 'OPEN',
    });
    const claimedElectric = makeCluster({
      ...openElectric,
      status: 'IN_PROGRESS',
    });

    expect(isUrgentUnclaimedIncident(openElectric)).toBe(true);
    expect(isUrgentUnclaimedIncident(claimedElectric)).toBe(false);
  });

  it('does not confuse "báo" / "bảo" with "bão" while catching real storms & "dây điện đứt"', () => {
    // Routine lighting report containing "báo" -> NOT urgent
    const routineLight = makeCluster({
      category: 'LIGHTING_ELECTRICAL',
      title: 'Tôi báo đèn đường không sáng từ tối qua',
    });
    expect(classifyUrgencyReason(routineLight)).toBeNull();
    expect(isUrgentUnclaimedIncident(routineLight)).toBe(false);

    // Non-urgent report containing "Báo" and "đảm bảo" -> NOT urgent
    const routinePothole = makeCluster({
      category: 'ROAD_DAMAGE',
      title: 'Báo cáo ổ gà trước hẻm nhỏ để đảm bảo đi lại',
    });
    expect(classifyUrgencyReason(routinePothole)).toBeNull();

    // Alternate word order electrical hazard with "báo": MUST detect electrical hazard
    expect(
      classifyUrgencyReason(
        makeCluster({
          category: 'LIGHTING_ELECTRICAL',
          title: 'Tôi báo có dây điện đứt rơi xuống đường',
        })
      )
    ).toBe('Sự cố điện nguy hiểm');

    // Genuine storm with diacritic "bão"
    expect(
      classifyUrgencyReason(
        makeCluster({
          category: 'ENVIRONMENT',
          title: 'Sau bão, cây đè ngang đường',
        })
      )
    ).toBe('Bão / ngập sâu / sập đổ');

    expect(
      classifyUrgencyReason(
        makeCluster({
          category: 'ROAD_DAMAGE',
          title: 'Ảnh hưởng bão số 3 làm tốc mái nhà dân',
        })
      )
    ).toBe('Bão / ngập sâu / sập đổ');
  });

  it('extracts clusterCode strictly from URGENT_INCIDENT_ALERT Expo notification payloads', () => {
    expect(
      extractUrgentAlertClusterCode({
        type: 'URGENT_INCIDENT_ALERT',
        clusterCode: 'CLUST_20261201_LX99',
        wardCode: 'AG_P_LONGXUYEN',
      })
    ).toBe('CLUST_20261201_LX99');

    expect(
      extractUrgentAlertClusterCode({
        type: 'DOSSIER_STATUS_UPDATED',
        dossierCode: 'HS-2026-001',
      })
    ).toBeNull();
    expect(extractUrgentAlertClusterCode(null)).toBeNull();
  });
});
